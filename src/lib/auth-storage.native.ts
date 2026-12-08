// On iOS and Android, Supabase keeps the session in an SQLite-backed localStorage
// (Expo's recommended setup), so players stay signed in between launches.
import 'expo-sqlite/localStorage/install';

export const authStorage = globalThis.localStorage;
