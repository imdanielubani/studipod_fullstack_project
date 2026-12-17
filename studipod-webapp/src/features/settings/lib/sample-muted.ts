import { create } from 'zustand';

/**
 * Muted and blocked (design 20B · Feed, "Settings, muted and blocked"): the sample account's
 * people muted in the Feed before this visit. People you mute or block in the Feed during
 * the visit come from the Feed's own store. In memory only, like the rest of the Feed.
 */
export type SampleMute = { personId: string; mutedOn: string };

export const SAMPLE_MUTES: readonly SampleMute[] = [
  { personId: 'tom-walker', mutedOn: '2026-12-03' },
  { personId: 'james-carter', mutedOn: '2026-11-28' },
];

type SampleMutedState = {
  mutes: readonly SampleMute[];
  unmute: (personId: string) => void;
};

export const useSampleMutes = create<SampleMutedState>((set) => ({
  mutes: SAMPLE_MUTES,
  unmute: (personId) =>
    set((state) => ({ mutes: state.mutes.filter((entry) => entry.personId !== personId) })),
}));
