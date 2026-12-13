import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type {
  BookingRecord,
  BusRoute,
  DepartureReminderRecord,
  FavoriteRouteRecord,
} from '../types/bus';
import { db, handleFirestoreError, OperationType } from './firebase';

export async function fetchTripOccupancy(tripId: string): Promise<string[] | null> {
  const path = `trips/${tripId}`;
  try {
    const snap = await getDoc(doc(db, 'trips', tripId));
    if (!snap.exists()) return null;
    const data = snap.data();
    return Array.isArray(data.occupiedSeats) ? (data.occupiedSeats as string[]) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeTripOccupancy(
  tripId: string,
  onSeats: (occupiedSeats: string[]) => void,
): Unsubscribe {
  const path = `trips/${tripId}`;
  return onSnapshot(
    doc(db, 'trips', tripId),
    (snapshot) => {
      if (snapshot.exists()) {
        const data = snapshot.data();
        if (Array.isArray(data.occupiedSeats)) {
          onSeats(data.occupiedSeats as string[]);
        }
      }
    },
    (error) => {
      handleFirestoreError(error, OperationType.GET, path);
    },
  );
}

export async function commitTripSeatOccupancy(
  route: BusRoute,
  newSeatIds: string[],
  currentOccupied: string[],
): Promise<void> {
  const path = `trips/${route.tripId}`;
  const docRef = doc(db, 'trips', route.tripId);
  try {
    const snap = await getDoc(docRef);
    const merged = Array.from(new Set([...currentOccupied, ...newSeatIds])).slice(0, 72);
    if (!snap.exists()) {
      await setDoc(docRef, {
        tripId: route.tripId,
        routeId: route.id,
        busModelId: route.busModelId,
        occupiedSeats: merged,
        isPublic: true,
        updatedAt: serverTimestamp(),
      });
    } else {
      const existingSeats = Array.isArray(snap.data().occupiedSeats)
        ? (snap.data().occupiedSeats as string[])
        : [];
      const unionSeats = Array.from(new Set([...existingSeats, ...merged])).slice(0, 72);
      await updateDoc(docRef, {
        occupiedSeats: unionSeats,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserBookings(userId: string): Promise<BookingRecord[]> {
  const path = `users/${userId}/bookings`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        bookingRef: String(data.bookingRef || ''),
        tripId: String(data.tripId || ''),
        routeId: String(data.routeId || ''),
        origin: String(data.origin || ''),
        destination: String(data.destination || ''),
        departureTime: '',
        arrivalTime: '',
        departureIso: String(data.departureIso || ''),
        busModelName: String(data.busModelName || ''),
        busModelId: '',
        seatNumbers: Array.isArray(data.seatNumbers) ? (data.seatNumbers as string[]) : [],
        passengerName: String(data.passengerName || ''),
        passengerEmail: String(data.passengerEmail || ''),
        passengerPhone: String(data.passengerPhone || ''),
        paymentMethod: (data.paymentMethod || 'card') as BookingRecord['paymentMethod'],
        totalPaid: Number(data.totalPaid || 0),
        status: (data.status || 'confirmed') as BookingRecord['status'],
        reminderLeadMinutes: Number(data.reminderLeadMinutes || 30),
        reminderEnabled: Boolean(data.reminderEnabled),
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveBookingToFirestore(
  userId: string,
  booking: BookingRecord,
): Promise<void> {
  const path = `users/${userId}/bookings/${booking.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'bookings', booking.id), {
      userId,
      tripId: booking.tripId.slice(0, 64),
      routeId: booking.routeId.slice(0, 64),
      bookingRef: booking.bookingRef.slice(0, 24),
      origin: booking.origin.slice(0, 100),
      destination: booking.destination.slice(0, 100),
      departureIso: booking.departureIso.slice(0, 40),
      busModelName: booking.busModelName.slice(0, 80),
      seatNumbers: booking.seatNumbers.slice(0, 6),
      passengerName: booking.passengerName.slice(0, 100),
      passengerEmail: booking.passengerEmail.slice(0, 120),
      passengerPhone: booking.passengerPhone.slice(0, 24),
      paymentMethod: booking.paymentMethod,
      totalPaid: booking.totalPaid,
      status: 'confirmed',
      reminderLeadMinutes: booking.reminderLeadMinutes,
      reminderEnabled: booking.reminderEnabled,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateBookingReminderInFirestore(
  userId: string,
  bookingId: string,
  reminderLeadMinutes: number,
  reminderEnabled: boolean,
): Promise<void> {
  const path = `users/${userId}/bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'bookings', bookingId), {
      reminderLeadMinutes,
      reminderEnabled,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cancelBookingInFirestore(userId: string, bookingId: string): Promise<void> {
  const path = `users/${userId}/bookings/${bookingId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'bookings', bookingId), {
      status: 'cancelled',
      reminderEnabled: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserFavorites(userId: string): Promise<FavoriteRouteRecord[]> {
  const path = `users/${userId}/favorites`;
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        routeId: String(data.routeId || d.id),
        origin: String(data.origin || ''),
        destination: String(data.destination || ''),
        busModelId: String(data.busModelId || ''),
        createdAtIso: data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFavoriteInFirestore(
  userId: string,
  route: BusRoute,
): Promise<void> {
  const path = `users/${userId}/favorites/${route.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'favorites', route.id), {
      userId,
      routeId: route.id,
      origin: route.origin.slice(0, 100),
      destination: route.destination.slice(0, 100),
      busModelId: route.busModelId,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFavoriteInFirestore(userId: string, routeId: string): Promise<void> {
  const path = `users/${userId}/favorites/${routeId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'favorites', routeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveReminderInFirestore(
  userId: string,
  reminder: DepartureReminderRecord,
): Promise<void> {
  const path = `users/${userId}/reminders/${reminder.id}`;
  try {
    await setDoc(doc(db, 'users', userId, 'reminders', reminder.id), {
      userId,
      bookingId: reminder.bookingId,
      routeLabel: reminder.routeLabel.slice(0, 140),
      departureIso: reminder.departureIso.slice(0, 40),
      leadMinutes: reminder.leadMinutes,
      status: 'scheduled',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReminderStatusInFirestore(
  userId: string,
  reminderId: string,
  status: 'scheduled' | 'sent' | 'dismissed',
  leadMinutes: number,
): Promise<void> {
  const path = `users/${userId}/reminders/${reminderId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'reminders', reminderId), {
      status,
      leadMinutes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
