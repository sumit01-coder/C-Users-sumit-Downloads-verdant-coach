import React, { useState } from 'react';
import { Bell, BellRing, Check, Copy, Heart, MapPin, ShieldCheck, Tag, Ticket, Trash2 } from 'lucide-react';
import { BUS_MODELS } from '../data/openSourceBusModels';
import type { NotificationSupportStatus } from '../services/notifications';
import type {
  BookingRecord,
  BusModel,
  BusRoute,
  DepartureReminderRecord,
  FavoriteRouteRecord,
} from '../types/bus';
import { calculateCancellationRefund, formatINR } from '../utils/bookingLogic';

interface TripsAndFavoritesProps {
  bookings: BookingRecord[];
  favorites: FavoriteRouteRecord[];
  reminders: DepartureReminderRecord[];
  allRoutes: BusRoute[];
  busModelsById: Record<string, BusModel>;
  notificationPermission: NotificationSupportStatus;
  onRequestNotifications: () => void;
  onTriggerReminderNow: (reminder: DepartureReminderRecord) => void;
  onUpdateReminderLead: (reminderId: string, leadMinutes: number) => void;
  onQuickBookFavorite: (route: BusRoute) => void;
  onRemoveFavorite: (routeId: string) => void;
  onTrackRouteOnMap: (route: BusRoute) => void;
  onCancelBooking: (bookingId: string) => void;
  onExploreRoutes: () => void;
}

export const TripsAndFavorites: React.FC<TripsAndFavoritesProps> = ({
  bookings,
  favorites,
  reminders,
  allRoutes,
  busModelsById,
  notificationPermission,
  onRequestNotifications,
  onTriggerReminderNow,
  onUpdateReminderLead,
  onQuickBookFavorite,
  onRemoveFavorite,
  onTrackRouteOnMap,
  onCancelBooking,
  onExploreRoutes,
}) => {
  const [copiedBookingId, setCopiedBookingId] = useState<string | null>(null);

  const handleCopyTicket = async (booking: BookingRecord) => {
    const lines = [
      `Verdant Coach mTicket · PNR ${booking.bookingRef}`,
      `Route: ${booking.origin} -> ${booking.destination}`,
      booking.boardingPoint ? `Boarding: ${booking.boardingPoint} (${booking.departureTime})` : `Departure: ${booking.departureTime}`,
      booking.droppingPoint ? `Dropping: ${booking.droppingPoint} (${booking.arrivalTime})` : `Arrival: ${booking.arrivalTime}`,
      `Passenger: ${booking.passengerName}`,
      `Seats: ${booking.seatNumbers.join(', ')}`,
      `Total Paid: ${formatINR(booking.totalPaid, true)}`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedBookingId(booking.id);
      window.setTimeout(() => setCopiedBookingId((id) => (id === booking.id ? null : id)), 2500);
    } catch {
      setCopiedBookingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Section 1: Departure Push Notification Reminders */}
      <section aria-labelledby="reminders-heading">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-emerald-100">
          <div>
            <p className="text-xs font-semibold text-emerald-700">
              Web Push &amp; Boarding Alerts
            </p>
            <h1 id="reminders-heading" className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
              My Trips, Reminders &amp; Saved Routes
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {notificationPermission === 'granted' ? (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">
                <BellRing className="w-4 h-4" aria-hidden="true" />
                <span>Push Reminders Enabled</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={onRequestNotifications}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Bell className="w-4 h-4" aria-hidden="true" />
                <span>
                  {notificationPermission === 'denied'
                    ? 'Notifications Blocked (In-App Active)'
                    : 'Enable Push Notifications'}
                </span>
              </button>
            )}
          </div>
        </div>

        <div className="mt-5">
          <h2 className="text-base font-bold text-slate-900">Departure Reminders</h2>
          {reminders.length === 0 ? (
            <div className="mt-3 p-6 border border-slate-200 rounded-xl bg-slate-50/50 text-sm text-slate-600">
              No departure reminders scheduled yet. Book a coach seat to automatically schedule boarding alerts.
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-4">
              {reminders.map((rem) => (
                <div
                  key={rem.id}
                  className="p-4 border border-emerald-200 rounded-xl bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-mono font-semibold text-emerald-700">
                      {rem.bookingRef} · {rem.status === 'sent' ? 'Alert Sent' : 'Scheduled'}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-slate-900">{rem.routeLabel}</p>
                    <p className="mt-0.5 text-xs text-slate-600">
                      Departure {rem.departureTime} · Notify {rem.leadMinutes} min prior
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Reminder lead time for ${rem.routeLabel}`}
                      value={rem.leadMinutes}
                      onChange={(e) => onUpdateReminderLead(rem.id, Number(e.target.value))}
                      className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value={15}>15m prior</option>
                      <option value={30}>30m prior</option>
                      <option value={60}>60m prior</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => onTriggerReminderNow(rem)}
                      className="h-9 px-3 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Send Test Alert
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Saved Favorite Routes for Quick Booking */}
      <section aria-labelledby="favorites-heading">
        <div className="flex items-center justify-between">
          <h2 id="favorites-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <Heart className="w-4 h-4 text-emerald-700 fill-emerald-700" aria-hidden="true" />
            <span>Saved Favorite Routes ({favorites.length})</span>
          </h2>
        </div>

        {favorites.length === 0 ? (
          <div className="mt-3 p-6 border border-slate-200 rounded-xl bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-slate-600">
              Save any corridor with the heart button while browsing to rebook in one click.
            </p>
            <button
              type="button"
              onClick={onExploreRoutes}
              className="px-4 py-2 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Explore Routes
            </button>
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {favorites.map((fav) => {
              const matchedRoute = allRoutes.find((r) => r.id === fav.routeId);
              const model = busModelsById[fav.busModelId] || BUS_MODELS[fav.busModelId];
              return (
                <div
                  key={fav.routeId}
                  className="p-4 border border-slate-200 hover:border-emerald-300 rounded-xl bg-white flex flex-col justify-between gap-4"
                >
                  <div>
                    <p className="text-xs font-mono text-emerald-700 font-semibold">
                      {matchedRoute?.routeCode || 'SAVED'} · {model?.shortName || fav.busModelId}
                    </p>
                    <p className="mt-1 text-base font-bold text-slate-900">
                      {fav.origin} → {fav.destination}
                    </p>
                    {matchedRoute && (
                      <p className="mt-1 text-xs text-slate-600 tabular-nums">
                        {matchedRoute.departureTime} → {matchedRoute.arrivalTime} · From {formatINR(matchedRoute.basePrice)}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => onRemoveFavorite(fav.routeId)}
                      aria-label={`Remove ${fav.origin} to ${fav.destination} from favorites`}
                      className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                    {matchedRoute && (
                      <button
                        type="button"
                        onClick={() => onQuickBookFavorite(matchedRoute)}
                        className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Quick Book
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Section 3: Confirmed Bookings / e-Tickets */}
      <section aria-labelledby="bookings-heading">
        <h2 id="bookings-heading" className="text-lg font-bold text-slate-900 flex items-center gap-2">
          <Ticket className="w-4 h-4 text-emerald-700" aria-hidden="true" />
          <span>Booked Tickets ({bookings.length})</span>
        </h2>

        {bookings.length === 0 ? (
          <div className="mt-3 p-8 border border-slate-200 rounded-xl bg-slate-50/50 text-center">
            <p className="text-sm font-medium text-slate-800">You have no booked tickets yet</p>
            <p className="mt-1 text-xs text-slate-500">
              Select a route, pick your seats on the coach layout, and complete checkout to view your pass here.
            </p>
            <button
              type="button"
              onClick={onExploreRoutes}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
            >
              Browse Available Coaches
            </button>
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            {bookings.map((booking) => {
              const route = allRoutes.find((r) => r.id === booking.routeId);
              const isCancelled = booking.status === 'cancelled';
              const depMs = Date.parse(booking.departureIso);
              const hoursUntil = Number.isFinite(depMs)
                ? Math.max(0, (depMs - Date.now()) / 3600000)
                : (route?.departureOffsetMinutes ?? 120) / 60;
              const refundPreview = calculateCancellationRefund(
                booking.totalPaid,
                hoursUntil,
                Boolean(route?.freeCancellation),
              );

              return (
                <div
                  key={booking.id}
                  className={`p-5 border rounded-xl bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    isCancelled ? 'border-slate-200 opacity-80' : 'border-emerald-200'
                  }`}
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-emerald-800">{booking.bookingRef}</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${isCancelled ? 'text-red-700' : 'text-emerald-700'}`}>
                        {isCancelled ? 'Cancelled' : 'Confirmed mTicket'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-500">{booking.busModelName}</span>
                    </div>

                    <p className="text-base font-bold text-slate-900">
                      {booking.origin} → {booking.destination}
                    </p>

                    {(booking.boardingPoint || booking.droppingPoint) && (
                      <p className="text-xs text-slate-600">
                        Boarding: <span className="font-medium text-slate-800">{booking.boardingPoint || booking.origin}</span> ({booking.departureTime}) → Dropping:{' '}
                        <span className="font-medium text-slate-800">{booking.droppingPoint || booking.destination}</span> ({booking.arrivalTime})
                      </p>
                    )}

                    <p className="text-xs text-slate-600">
                      Passenger: <span className="font-medium text-slate-800">{booking.passengerName}</span>
                      {booking.passengerGender ? ` (${booking.passengerGender})` : ''} · Seats:{' '}
                      <span className="font-mono font-semibold text-emerald-800">
                        {booking.seatNumbers.join(', ')}
                      </span>{' '}
                      · Paid:{' '}
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {formatINR(booking.totalPaid, true)}
                      </span>
                    </p>

                    {(booking.promoCode || booking.insuranceSelected || isCancelled) && (
                      <div className="pt-1 flex flex-wrap items-center gap-2 text-[11px]">
                        {booking.promoCode && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
                            <Tag className="w-3 h-3" aria-hidden="true" />
                            <span>
                              {booking.promoCode} (−{formatINR(booking.promoDiscount || 0)})
                            </span>
                          </span>
                        )}
                        {booking.insuranceSelected && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 font-medium">
                            <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                            <span>Travel Insured (+{formatINR(booking.insuranceFee || 0)})</span>
                          </span>
                        )}
                        {isCancelled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-800 font-mono font-semibold">
                            Estimated Refund: {formatINR(booking.refundAmount ?? 0, true)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {!isCancelled && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyTicket(booking)}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 hover:border-emerald-300 rounded-lg transition-colors whitespace-nowrap"
                      >
                        {copiedBookingId === booking.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedBookingId === booking.id ? 'mTicket Copied' : 'Copy mTicket'}</span>
                      </button>
                      {route && (
                        <button
                          type="button"
                          onClick={() => onTrackRouteOnMap(route)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
                        >
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Track Bus</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onCancelBooking(booking.id)}
                        className="px-3.5 py-2 text-xs font-medium text-slate-700 hover:text-red-700 border border-slate-200 hover:border-red-200 rounded-lg transition-colors whitespace-nowrap"
                      >
                        Cancel (Refund {formatINR(refundPreview.refundAmount)})
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
