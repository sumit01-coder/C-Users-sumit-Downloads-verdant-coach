import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { BellRing, ShieldCheck, X } from 'lucide-react';
import { BusOwnerStudio } from './components/BusOwnerStudio';
import { FleetShowcase } from './components/FleetShowcase';
import { LiveBusMap } from './components/LiveBusMap';
import { Navbar, type AppTab } from './components/Navbar';
import { RouteExplorer } from './components/RouteExplorer';
import { SeatBookingModal } from './components/SeatBookingModal';
import { SignInModal } from './components/SignInModal';
import { TripsAndFavorites } from './components/TripsAndFavorites';
import { BUS_MODELS } from './data/openSourceBusModels';
import { BUS_ROUTES } from './data/routesData';
import { auth, signInWithGoogle, signOutAccount } from './services/firebase';
import {
  addFavoriteInFirestore,
  cancelBookingInFirestore,
  commitTripSeatOccupancy,
  fetchTripOccupancy,
  fetchUserBookings,
  fetchUserFavorites,
  removeFavoriteInFirestore,
  saveBookingToFirestore,
  saveReminderInFirestore,
  subscribeTripOccupancy,
  updateBookingReminderInFirestore,
  updateReminderStatusInFirestore,
} from './services/firestoreSync';
import {
  getNotificationPermissionStatus,
  requestBrowserNotificationPermission,
  triggerBrowserPushNotification,
  type NotificationSupportStatus,
} from './services/notifications';
import {
  FALLBACK_GITHUB_BUS_REPOS,
  fetchGitHubBusRepositories,
} from './services/githubBusRepos';
import type {
  AccountRole,
  AppAuthSession,
  BookingRecord,
  BusModel,
  BusRoute,
  DepartureReminderRecord,
  FavoriteRouteRecord,
  GitHubBusRepoRecord,
  PassengerInput,
  PaymentMethod,
} from './types/bus';
import { calculateCancellationRefund, formatINR } from './utils/bookingLogic';

const LS_BOOKINGS = 'verdant_in_bookings_v2';
const LS_FAVORITES = 'verdant_in_favorites_v2';
const LS_REMINDERS = 'verdant_in_reminders_v2';
const LS_OCCUPANCY = 'verdant_in_occupancy_v2';
const LS_CUSTOM_MODELS = 'verdant_in_custom_models_v2';
const LS_CUSTOM_ROUTES = 'verdant_in_custom_routes_v2';
const LS_AUTH_SESSION = 'verdant_in_auth_session_v1';

function readLocalJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('explore');
  const [user, setUser] = useState<User | null>(null);
  const [authSession, setAuthSession] = useState<AppAuthSession | null>(() =>
    readLocalJson<AppAuthSession | null>(LS_AUTH_SESSION, null),
  );
  const [signInModalRole, setSignInModalRole] = useState<AccountRole | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);

  const [selectedRouteForSeats, setSelectedRouteForSeats] = useState<BusRoute | null>(null);
  const [mapFocusRouteId, setMapFocusRouteId] = useState<string | null>(null);

  const [customModelsById, setCustomModelsById] = useState<Record<string, BusModel>>(() =>
    readLocalJson<Record<string, BusModel>>(LS_CUSTOM_MODELS, {}),
  );
  const [customRoutesById, setCustomRoutesById] = useState<Record<string, BusRoute>>(() =>
    readLocalJson<Record<string, BusRoute>>(LS_CUSTOM_ROUTES, {}),
  );

  const busModelsById = useMemo(
    () => ({ ...BUS_MODELS, ...customModelsById }),
    [customModelsById],
  );

  const allRoutes = useMemo(() => {
    const mergedMap = new Map<string, BusRoute>();
    for (const r of BUS_ROUTES) mergedMap.set(r.id, r);
    for (const r of Object.values(customRoutesById)) mergedMap.set(r.id, r);
    return Array.from(mergedMap.values());
  }, [customRoutesById]);

  const [occupancyByTrip, setOccupancyByTrip] = useState<Record<string, string[]>>(() => {
    const base: Record<string, string[]> = {};
    for (const r of BUS_ROUTES) {
      base[r.tripId] = r.initialOccupiedSeats;
    }
    const storedRoutes = readLocalJson<Record<string, BusRoute>>(LS_CUSTOM_ROUTES, {});
    for (const r of Object.values(storedRoutes)) {
      base[r.tripId] = r.initialOccupiedSeats;
    }
    const stored = readLocalJson<Record<string, string[]>>(LS_OCCUPANCY, {});
    for (const [tripId, seats] of Object.entries(stored)) {
      base[tripId] = Array.from(new Set([...(base[tripId] || []), ...seats]));
    }
    return base;
  });

  const [bookings, setBookings] = useState<BookingRecord[]>(() =>
    readLocalJson<BookingRecord[]>(LS_BOOKINGS, []),
  );
  const [favorites, setFavorites] = useState<FavoriteRouteRecord[]>(() =>
    readLocalJson<FavoriteRouteRecord[]>(LS_FAVORITES, []),
  );
  const [reminders, setReminders] = useState<DepartureReminderRecord[]>(() =>
    readLocalJson<DepartureReminderRecord[]>(LS_REMINDERS, []),
  );

  const [notificationPermission, setNotificationPermission] = useState<NotificationSupportStatus>(
    () => getNotificationPermissionStatus(),
  );
  const [toastBanner, setToastBanner] = useState<{ title: string; body: string } | null>(null);

  const [githubRepos, setGithubRepos] = useState<GitHubBusRepoRecord[]>(FALLBACK_GITHUB_BUS_REPOS);
  const [githubSyncSource, setGithubSyncSource] = useState<'github-api' | 'cached' | 'fallback'>('fallback');
  const [githubSyncedAtIso, setGithubSyncedAtIso] = useState<string>(() => new Date().toISOString());
  const [githubSyncing, setGithubSyncing] = useState<boolean>(false);

  const syncGitHubRepos = useCallback(async (forceRefresh = false) => {
    setGithubSyncing(true);
    try {
      const result = await fetchGitHubBusRepositories(forceRefresh);
      setGithubRepos(result.repos);
      setGithubSyncSource(result.source);
      setGithubSyncedAtIso(result.syncedAtIso);
    } finally {
      setGithubSyncing(false);
    }
  }, []);

  useEffect(() => {
    void syncGitHubRepos(false);
  }, [syncGitHubRepos]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [activeTab]);

  const showToast = useCallback((title: string, body: string) => {
    setToastBanner({ title, body });
  }, []);

  useEffect(() => {
    if (!toastBanner) return;
    const t = window.setTimeout(() => setToastBanner(null), 6500);
    return () => window.clearTimeout(t);
  }, [toastBanner]);

  // Persist local fallback state
  useEffect(() => {
    try {
      window.localStorage.setItem(LS_BOOKINGS, JSON.stringify(bookings));
    } catch {
      // ignore storage quota
    }
  }, [bookings]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_FAVORITES, JSON.stringify(favorites));
    } catch {
      // ignore storage quota
    }
  }, [favorites]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_REMINDERS, JSON.stringify(reminders));
    } catch {
      // ignore storage quota
    }
  }, [reminders]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_OCCUPANCY, JSON.stringify(occupancyByTrip));
    } catch {
      // ignore storage quota
    }
  }, [occupancyByTrip]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_CUSTOM_MODELS, JSON.stringify(customModelsById));
    } catch {
      // ignore storage quota
    }
  }, [customModelsById]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_CUSTOM_ROUTES, JSON.stringify(customRoutesById));
    } catch {
      // ignore storage quota
    }
  }, [customRoutesById]);

  useEffect(() => {
    try {
      if (authSession) {
        window.localStorage.setItem(LS_AUTH_SESSION, JSON.stringify(authSession));
      } else {
        window.localStorage.removeItem(LS_AUTH_SESSION);
      }
    } catch {
      // ignore storage quota
    }
  }, [authSession]);

  // Firebase Auth listener & initial Firestore sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      // Fetch public trip occupancy from Firestore if available
      for (const route of BUS_ROUTES) {
        try {
          const remoteSeats = await fetchTripOccupancy(route.tripId);
          if (remoteSeats && remoteSeats.length > 0) {
            setOccupancyByTrip((prev) => ({
              ...prev,
              [route.tripId]: Array.from(new Set([...(prev[route.tripId] || []), ...remoteSeats])),
            }));
          }
        } catch {
          // Non-fatal if offline or unprovisioned
        }
      }

      if (firebaseUser && firebaseUser.emailVerified) {
        try {
          const [remoteBookings, remoteFavs] = await Promise.all([
            fetchUserBookings(firebaseUser.uid),
            fetchUserFavorites(firebaseUser.uid),
          ]);
          if (remoteBookings.length > 0) {
            setBookings((prev) => {
              const byId = new Map(prev.map((b) => [b.id, b]));
              for (const rb of remoteBookings) byId.set(rb.id, rb);
              return Array.from(byId.values());
            });
          }
          if (remoteFavs.length > 0) {
            setFavorites((prev) => {
              const byId = new Map(prev.map((f) => [f.routeId, f]));
              for (const rf of remoteFavs) byId.set(rf.routeId, rf);
              return Array.from(byId.values());
            });
          }
        } catch (err) {
          console.error('Failed loading user data:', err);
        }
      }
    });
    return unsub;
  }, []);

  // Real-time Firestore listener for currently open seat layout modal
  useEffect(() => {
    if (!authReady || !selectedRouteForSeats) return;
    const tripId = selectedRouteForSeats.tripId;
    const unsub = subscribeTripOccupancy(tripId, (seats) => {
      setOccupancyByTrip((prev) => ({
        ...prev,
        [tripId]: Array.from(new Set([...(prev[tripId] || []), ...seats])),
      }));
    });
    return unsub;
  }, [authReady, selectedRouteForSeats]);

  const favoriteRouteIds = useMemo(
    () => new Set(favorites.map((f) => f.routeId)),
    [favorites],
  );

  const handlePortalSignIn = (session: AppAuthSession) => {
    setAuthSession(session);
    setSignInModalRole(null);
    if (session.role === 'admin') {
      setActiveTab('admin');
    }
    showToast(
      session.role === 'admin' ? 'Signed in as Admin (Bus Owner)' : 'Signed in as Passenger',
      `${session.displayName} (${session.email})`,
    );
  };

  const handleGoogleSignIn = async (role: AccountRole) => {
    setAuthLoading(true);
    try {
      const credential = await signInWithGoogle();
      const signedUser = credential?.user;
      if (signedUser) {
        const nextSession: AppAuthSession = {
          uid: signedUser.uid,
          displayName: signedUser.displayName || signedUser.email || (role === 'admin' ? 'Bus Owner' : 'Passenger'),
          email: signedUser.email || '',
          role,
          authProvider: 'google',
        };
        setAuthSession(nextSession);
        setSignInModalRole(null);
        if (role === 'admin') {
          setActiveTab('admin');
        }
        showToast(
          role === 'admin' ? 'Signed in as Admin (Google)' : 'Signed in (Google)',
          'Your bookings, saved routes, and account preferences are synced.',
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled';
      showToast('Sign-in skipped', msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    if (user) {
      await signOutAccount();
    }
    setAuthSession(null);
    showToast('Signed out', 'You are now browsing as a guest.');
  };

  const handleToggleFavorite = async (route: BusRoute) => {
    const isFav = favoriteRouteIds.has(route.id);
    if (isFav) {
      setFavorites((prev) => prev.filter((f) => f.routeId !== route.id));
      showToast('Removed from favorites', `${route.origin} → ${route.destination}`);
      if (user && user.emailVerified) {
        try {
          await removeFavoriteInFirestore(user.uid, route.id);
        } catch {
          // ignore
        }
      }
    } else {
      const fav: FavoriteRouteRecord = {
        routeId: route.id,
        origin: route.origin,
        destination: route.destination,
        busModelId: route.busModelId,
        createdAtIso: new Date().toISOString(),
      };
      setFavorites((prev) => [fav, ...prev.filter((f) => f.routeId !== route.id)]);
      showToast('Route saved', `${route.origin} → ${route.destination} added for quick booking.`);
      if (user && user.emailVerified) {
        try {
          await addFavoriteInFirestore(user.uid, route);
        } catch {
          // ignore
        }
      }
    }
  };

  const handleSaveCustomBusAndRoute = (params: {
    model: BusModel;
    route: BusRoute;
    occupiedSeats: string[];
  }) => {
    const { model, route, occupiedSeats } = params;
    setCustomModelsById((prev) => ({ ...prev, [model.id]: model }));
    setCustomRoutesById((prev) => ({ ...prev, [route.id]: route }));
    setOccupancyByTrip((prev) => ({ ...prev, [route.tripId]: occupiedSeats }));
    showToast('Bus & berth map published', `${route.routeCode} · ${model.name} is now live.`);
  };

  const handleDeleteCustomRoute = (routeId: string) => {
    setCustomRoutesById((prev) => {
      const next = { ...prev };
      delete next[routeId];
      return next;
    });
    showToast('Custom bus removed', 'The selected custom coach has been deleted.');
  };

  const handleResetDefaultFleet = () => {
    setCustomModelsById({});
    setCustomRoutesById({});
    const resetOcc: Record<string, string[]> = {};
    for (const r of BUS_ROUTES) resetOcc[r.tripId] = r.initialOccupiedSeats;
    setOccupancyByTrip(resetOcc);
    showToast('Fleet reset', 'Restored default Indian coaches and routes.');
  };

  const handleConfirmBooking = async (params: {
    route: BusRoute;
    seatNumbers: string[];
    boardingPoint: string;
    droppingPoint: string;
    passenger: PassengerInput;
    paymentMethod: PaymentMethod;
    totalPaid: number;
    reminderLeadMinutes: number;
    promoCode?: string;
    promoDiscount?: number;
    insuranceSelected?: boolean;
    insuranceFee?: number;
  }): Promise<BookingRecord> => {
    const {
      route,
      seatNumbers,
      boardingPoint,
      droppingPoint,
      passenger,
      paymentMethod,
      totalPaid,
      reminderLeadMinutes,
      promoCode,
      promoDiscount,
      insuranceSelected,
      insuranceFee,
    } = params;
    const busModel = busModelsById[route.busModelId] || BUS_MODELS[route.busModelId];
    const now = new Date();
    const depDate = new Date(now.getTime() + route.departureOffsetMinutes * 60000);
    const id = `bk-${Date.now()}`;
    const bookingRef = `VC-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

    const booking: BookingRecord = {
      id,
      bookingRef,
      tripId: route.tripId,
      routeId: route.id,
      origin: route.origin,
      destination: route.destination,
      boardingPoint,
      droppingPoint,
      departureTime: route.departureTime,
      arrivalTime: route.arrivalTime,
      departureIso: depDate.toISOString(),
      busModelName: busModel.name,
      busModelId: busModel.id,
      seatNumbers,
      passengerName: passenger.fullName.trim(),
      passengerEmail: passenger.email.trim(),
      passengerPhone: passenger.phone.trim(),
      passengerGender: passenger.gender,
      paymentMethod,
      promoCode,
      promoDiscount,
      insuranceSelected,
      insuranceFee,
      totalPaid,
      status: 'confirmed',
      reminderLeadMinutes,
      reminderEnabled: true,
      createdAtIso: now.toISOString(),
    };

    const currentOccupied = occupancyByTrip[route.tripId] || route.initialOccupiedSeats;
    const updatedOccupied = Array.from(new Set([...currentOccupied, ...seatNumbers]));

    setOccupancyByTrip((prev) => ({
      ...prev,
      [route.tripId]: updatedOccupied,
    }));

    setBookings((prev) => [booking, ...prev]);

    const reminder: DepartureReminderRecord = {
      id: `rem-${id}`,
      bookingId: id,
      bookingRef,
      routeLabel: `${route.origin} → ${route.destination} (${route.routeCode})`,
      departureIso: depDate.toISOString(),
      departureTime: route.departureTime,
      leadMinutes: reminderLeadMinutes,
      status: 'scheduled',
    };
    setReminders((prev) => [reminder, ...prev]);

    if (user && user.emailVerified) {
      await Promise.all([
        commitTripSeatOccupancy(route, seatNumbers, currentOccupied),
        saveBookingToFirestore(user.uid, booking),
        saveReminderInFirestore(user.uid, reminder),
      ]);
    }

    return booking;
  };

  const handleRequestNotifications = async () => {
    const status = await requestBrowserNotificationPermission();
    setNotificationPermission(status);
    if (status === 'granted') {
      triggerBrowserPushNotification(
        'Verdant Coach Reminders Active',
        'You will receive boarding alerts prior to your scheduled coach departures.',
      );
      showToast('Push notifications enabled', 'Departure alerts are now active in your browser.');
    } else {
      showToast(
        'In-app alerts active',
        'Browser notifications were not granted, so departure alerts will appear directly in the app.',
      );
    }
  };

  const handleTriggerReminder = async (reminder: DepartureReminderRecord) => {
    const title = `Departure Reminder · ${reminder.bookingRef}`;
    const body = `${reminder.routeLabel} departs at ${reminder.departureTime}. Boarding gate opens ${reminder.leadMinutes} min prior.`;
    triggerBrowserPushNotification(title, body, reminder.id);
    showToast(title, body);

    setReminders((prev) =>
      prev.map((r) => (r.id === reminder.id ? { ...r, status: 'sent' } : r)),
    );
    if (user && user.emailVerified) {
      try {
        await updateReminderStatusInFirestore(user.uid, reminder.id, 'sent', reminder.leadMinutes);
      } catch {
        // ignore
      }
    }
  };

  const handleSendTestNotificationFromBooking = (booking: BookingRecord) => {
    const rem = reminders.find((r) => r.bookingId === booking.id);
    if (rem) {
      handleTriggerReminder(rem);
    } else {
      const title = `Boarding Reminder · ${booking.bookingRef}`;
      const body = `${booking.origin} → ${booking.destination} (${booking.departureTime}) · Seats ${booking.seatNumbers.join(', ')}`;
      triggerBrowserPushNotification(title, body, booking.id);
      showToast(title, body);
    }
  };

  const handleUpdateReminderLead = async (reminderId: string, leadMinutes: number) => {
    const rem = reminders.find((r) => r.id === reminderId);
    setReminders((prev) =>
      prev.map((r) => (r.id === reminderId ? { ...r, leadMinutes } : r)),
    );
    if (rem) {
      setBookings((prev) =>
        prev.map((b) =>
          b.id === rem.bookingId ? { ...b, reminderLeadMinutes: leadMinutes } : b,
        ),
      );
      if (user && user.emailVerified) {
        try {
          await Promise.all([
            updateReminderStatusInFirestore(user.uid, reminderId, rem.status, leadMinutes),
            updateBookingReminderInFirestore(user.uid, rem.bookingId, leadMinutes, true),
          ]);
        } catch {
          // ignore
        }
      }
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    const target = bookings.find((b) => b.id === bookingId);
    const matchedRoute = target ? allRoutes.find((r) => r.id === target.routeId) : undefined;
    let refundAmount = 0;
    let refundPct = 0;

    if (target) {
      const depMs = Date.parse(target.departureIso);
      const hoursUntil = Number.isFinite(depMs)
        ? Math.max(0, (depMs - Date.now()) / 3600000)
        : (matchedRoute?.departureOffsetMinutes ?? 120) / 60;
      const calc = calculateCancellationRefund(
        target.totalPaid,
        hoursUntil,
        Boolean(matchedRoute?.freeCancellation),
      );
      refundAmount = calc.refundAmount;
      refundPct = calc.refundPct;
    }

    const cancelledAtIso = new Date().toISOString();
    setBookings((prev) =>
      prev.map((b) =>
        b.id === bookingId
          ? {
              ...b,
              status: 'cancelled',
              reminderEnabled: false,
              refundAmount,
              cancelledAtIso,
            }
          : b,
      ),
    );
    setReminders((prev) =>
      prev.map((r) => (r.bookingId === bookingId ? { ...r, status: 'dismissed' } : r)),
    );
    showToast(
      'Ticket cancelled',
      target
        ? `${target.bookingRef} cancelled · Estimated ${formatINR(refundAmount, true)} (${refundPct}%) refund initiated.`
        : 'Your booking has been marked as cancelled.',
    );
    if (user && user.emailVerified) {
      try {
        await cancelBookingInFirestore(user.uid, bookingId);
      } catch {
        // ignore
      }
    }
  };

  const handleTrackRouteOnMap = (route: BusRoute) => {
    setMapFocusRouteId(route.id);
    setActiveTab('live-map');
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        session={authSession}
        authLoading={authLoading}
        onOpenSignIn={(role = 'user') => setSignInModalRole(role)}
        onSignOut={handleSignOut}
        tripsCount={bookings.filter((b) => b.status === 'confirmed').length}
        favoritesCount={favorites.length}
      />

      {/* Push / In-App Notification Toast */}
      {toastBanner && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:bottom-5 sm:left-auto sm:right-5 sm:max-w-sm sm:w-full z-50 bg-white border border-emerald-300 shadow-xl rounded-xl p-4 flex items-start gap-3"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <BellRing className="w-4 h-4" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-xs font-bold text-emerald-900">{toastBanner.title}</p>
            <p className="mt-0.5 text-xs text-slate-600 leading-relaxed">{toastBanner.body}</p>
          </div>
          <button
            type="button"
            onClick={() => setToastBanner(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-700 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'explore' && (
          <RouteExplorer
            routes={allRoutes}
            busModelsById={busModelsById}
            occupancyByTrip={occupancyByTrip}
            favoriteRouteIds={favoriteRouteIds}
            onToggleFavorite={handleToggleFavorite}
            onSelectRouteForSeats={setSelectedRouteForSeats}
            onTrackRouteOnMap={handleTrackRouteOnMap}
          />
        )}

        {activeTab === 'live-map' && (
          <LiveBusMap
            routes={allRoutes}
            busModelsById={busModelsById}
            occupancyByTrip={occupancyByTrip}
            initialSelectedRouteId={mapFocusRouteId}
            onSelectRouteForSeats={setSelectedRouteForSeats}
          />
        )}

        {activeTab === 'trips' && (
          <TripsAndFavorites
            bookings={bookings}
            favorites={favorites}
            reminders={reminders}
            allRoutes={allRoutes}
            busModelsById={busModelsById}
            notificationPermission={notificationPermission}
            onRequestNotifications={handleRequestNotifications}
            onTriggerReminderNow={handleTriggerReminder}
            onUpdateReminderLead={handleUpdateReminderLead}
            onQuickBookFavorite={(route) => setSelectedRouteForSeats(route)}
            onRemoveFavorite={(routeId) => {
              const route = allRoutes.find((r) => r.id === routeId);
              if (route) handleToggleFavorite(route);
            }}
            onTrackRouteOnMap={handleTrackRouteOnMap}
            onCancelBooking={handleCancelBooking}
            onExploreRoutes={() => setActiveTab('explore')}
          />
        )}

        {activeTab === 'fleet' && (
          <FleetShowcase
            busModels={Object.values(busModelsById)}
            routes={allRoutes}
            githubRepos={githubRepos}
            githubSyncSource={githubSyncSource}
            githubSyncedAtIso={githubSyncedAtIso}
            githubSyncing={githubSyncing}
            onRefreshGitHubRepos={() => void syncGitHubRepos(true)}
            onSelectRouteForSeats={setSelectedRouteForSeats}
          />
        )}

        {activeTab === 'admin' &&
          (authSession?.role === 'admin' ? (
            <BusOwnerStudio
              modelsById={busModelsById}
              routes={allRoutes}
              occupancyByTrip={occupancyByTrip}
              onSaveBusAndRoute={handleSaveCustomBusAndRoute}
              onDeleteCustomRoute={handleDeleteCustomRoute}
              onResetDefaults={handleResetDefaultFleet}
              onPreviewBookingModal={(route) => setSelectedRouteForSeats(route)}
            />
          ) : (
            <section className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
              <div className="bg-white border border-emerald-200 rounded-2xl shadow-sm p-8 text-center space-y-4">
                <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
                  <ShieldCheck className="w-6 h-6" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h1 className="text-xl font-bold text-emerald-950">
                    Owner Studio Requires Admin Login
                  </h1>
                  <p className="text-sm text-slate-600 max-w-md mx-auto">
                    Sign in with a Bus Owner (Admin) account to upload bus photos, toggle AC / Non-AC &amp; Sleeper layouts, customize individual berths, and publish new routes.
                  </p>
                </div>
                {authSession?.role === 'user' && (
                  <p className="text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2 inline-block">
                    Currently signed in as Passenger ({authSession.displayName}). Switch to Admin to unlock Owner Studio.
                  </p>
                )}
                <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSignInModalRole('admin')}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold transition-colors whitespace-nowrap"
                  >
                    Sign In as Admin (Bus Owner)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('explore')}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 hover:border-emerald-300 text-slate-700 text-sm font-medium transition-colors whitespace-nowrap"
                  >
                    Explore Routes
                  </button>
                </div>
              </div>
            </section>
          ))}
      </main>

      {signInModalRole !== null && (
        <SignInModal
          initialRole={signInModalRole}
          authLoading={authLoading}
          onClose={() => setSignInModalRole(null)}
          onPortalSignIn={handlePortalSignIn}
          onGoogleSignIn={handleGoogleSignIn}
        />
      )}

      {selectedRouteForSeats && (
        <SeatBookingModal
          route={selectedRouteForSeats}
          busModelsById={busModelsById}
          occupiedSeats={
            occupancyByTrip[selectedRouteForSeats.tripId] ||
            selectedRouteForSeats.initialOccupiedSeats
          }
          githubRepos={githubRepos}
          githubSyncSource={githubSyncSource}
          onRefreshGitHubRepos={() => void syncGitHubRepos(true)}
          onClose={() => setSelectedRouteForSeats(null)}
          onConfirmBooking={handleConfirmBooking}
          onTrackLiveBus={handleTrackRouteOnMap}
          onSendTestNotification={handleSendTestNotificationFromBooking}
          defaultEmail={authSession?.email || user?.email || ''}
          defaultName={authSession?.displayName || user?.displayName || ''}
        />
      )}

      <footer className="border-t border-emerald-100 bg-emerald-50/20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
          <p className="font-medium text-slate-700">
            Verdant Coach · Open-Source GTFS &amp; Real-Time Intercity Transit
          </p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setActiveTab('explore')}
              className="hover:text-emerald-800 transition-colors"
            >
              Routes
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('live-map')}
              className="hover:text-emerald-800 transition-colors"
            >
              Live Map
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('fleet')}
              className="hover:text-emerald-800 transition-colors"
            >
              Open-Source Fleet
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('admin')}
              className="hover:text-emerald-800 transition-colors"
            >
              Owner Studio
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('trips')}
              className="hover:text-emerald-800 transition-colors"
            >
              Reminders &amp; Tickets
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
