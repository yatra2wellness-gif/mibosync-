import { create } from 'zustand';
import { CoachApprovalStatus, UserRole } from '@mibosync/shared';

export interface AuthUser {
  id: string;
  email: string;
  phone: string;
  fullName: string;
  role: UserRole;
}

interface MiboState {
  token: string | null;
  user: AuthUser | null;
  coachApprovalStatus: CoachApprovalStatus;
  coachPlanId: string | null;
  memberPackCredits: number;
  memberMonthlyCredits: number;
  setSession: (token: string, user: AuthUser) => void;
  setCoachState: (status: CoachApprovalStatus, planId: string | null) => void;
  setMemberCredits: (packCredits: number, monthlyCredits: number) => void;
  logout: () => void;
}

export const useMiboStore = create<MiboState>((set) => ({
  token: null,
  user: null,
  coachApprovalStatus: 'DRAFT',
  coachPlanId: null,
  memberPackCredits: 0,
  memberMonthlyCredits: 0,
  setSession: (token, user) => set({ token, user }),
  setCoachState: (coachApprovalStatus, coachPlanId) => set({ coachApprovalStatus, coachPlanId }),
  setMemberCredits: (memberPackCredits, memberMonthlyCredits) =>
    set({ memberPackCredits, memberMonthlyCredits }),
  logout: () =>
    set({
      token: null,
      user: null,
      coachApprovalStatus: 'DRAFT',
      coachPlanId: null,
      memberPackCredits: 0,
      memberMonthlyCredits: 0,
    }),
}));
