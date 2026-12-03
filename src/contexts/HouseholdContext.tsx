import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getLocalDateString } from '../domain/dateUtils';
import {
  subscribeHousehold,
  subscribeHouseholdMembers,
} from '../services/householdService';
import { subscribeCategories, subscribeTasks } from '../services/taskService';
import { Category, Household, TaskTemplate, UserProfile } from '../types/models';
import { useAuth } from './AuthContext';

interface HouseholdContextValue {
  household: Household | null;
  members: UserProfile[];
  kids: UserProfile[];
  categories: Category[];
  tasks: TaskTemplate[];
  todayDateStr: string;
  loading: boolean;
  isOnline: boolean;
}

const HouseholdContext = createContext<HouseholdContextValue | null>(null);

export function HouseholdProvider({ children }: { children: React.ReactNode }) {
  const { profile } = useAuth();
  const householdId = profile?.householdId ?? null;

  const [household, setHousehold] = useState<Household | null>(null);
  const [members, setMembers] = useState<UserProfile[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [tasks, setTasks] = useState<TaskTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(() => navigator.onLine);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  useEffect(() => {
    if (!householdId) {
      setHousehold(null);
      setMembers([]);
      setCategories([]);
      setTasks([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const unsubH = subscribeHousehold(householdId, (h) => {
      setHousehold(h);
      setLoading(false);
    });
    const unsubM = subscribeHouseholdMembers(householdId, setMembers);
    const unsubC = subscribeCategories(householdId, setCategories);
    const unsubT = subscribeTasks(householdId, setTasks);

    return () => {
      unsubH();
      unsubM();
      unsubC();
      unsubT();
    };
  }, [householdId]);

  const kids = useMemo(
    () => members.filter((m) => m.role === 'kid' && m.deletedAt == null),
    [members]
  );

  const todayDateStr = useMemo(
    () => getLocalDateString(new Date(), household?.timezone),
    [household?.timezone]
  );

  return (
    <HouseholdContext.Provider
      value={{
        household,
        members,
        kids,
        categories,
        tasks,
        todayDateStr,
        loading,
        isOnline,
      }}
    >
      {children}
    </HouseholdContext.Provider>
  );
}

export function useHousehold(): HouseholdContextValue {
  const ctx = useContext(HouseholdContext);
  if (!ctx) throw new Error('useHousehold must be used inside HouseholdProvider');
  return ctx;
}
