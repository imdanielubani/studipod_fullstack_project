import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ObjectStorage } from '../../integrations/cloudflare-r2/object-storage';
import type { CatalogueSnapshot } from '../../modules/catalogue/catalogue-snapshot';
import { CatalogueStore } from '../../modules/catalogue/catalogue-store.service';
import { fullName, MatchingPoolService } from '../../modules/matching/matching-pool.service';
import { initialsOf, professionOf } from '../partners/partner-views';
import { loadFeedViewer } from './feed-viewer';

/** How the viewer is linked to someone in the feed. */
export type FeedRelationship = 'you' | 'partner' | 'requested' | 'none';

/** Who is looking at the feed, and everyone they are tied to. */
export interface FeedViewer {
  readonly id: string;
  readonly isEmailVerified: boolean;
  /** My exams: posts shared with these exams show to them. */
  readonly examIds: readonly string[];
  readonly partnerIds: ReadonlySet<string>;
  /** People they sent a partner request that is still waiting. */
  readonly requestedIds: ReadonlySet<string>;
  /** Blocked either way: neither sees the other anywhere in the feed. */
  readonly blockedIds: readonly string[];
  readonly mutedIds: readonly string[];
  readonly unfollowedIds: readonly string[];
}

export interface FeedPersonView {
  readonly id: string;
  readonly fullName: string;
  readonly initials: string;
  readonly avatarUrl: string | null;
  /** "Medical doctor"; empty when they hide it or haven't said. */
  readonly profession: string;
  /** Their main exam ("Final FRCA"); empty without one. */
  readonly exam: string;
  readonly relationship: FeedRelationship;
}

/** People by id, as the viewer sees them. */
export type PeopleMap = ReadonlyMap<string, FeedPersonView>;

/** What every Feed call needs: the viewer, people, the catalogue and signed file links. */
@Injectable()
export class FeedContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly pool: MatchingPoolService,
    private readonly store: CatalogueStore,
    private readonly storage: ObjectStorage,
  ) {}

  viewer(userId: string): Promise<FeedViewer> {
    return loadFeedViewer(this.prisma, userId);
  }

  catalogue(): Promise<CatalogueSnapshot> {
    return this.store.snapshot();
  }

  relationship(viewer: FeedViewer, personId: string): FeedRelationship {
    if (personId === viewer.id) return 'you';
    if (viewer.partnerIds.has(personId)) return 'partner';
    if (viewer.requestedIds.has(personId)) return 'requested';
    return 'none';
  }

  /** The people with these ids as the viewer sees them; unknown ids are left out. */
  async people(viewer: FeedViewer, ids: Iterable<string>): Promise<PeopleMap> {
    const unique = [...new Set(ids)];
    if (unique.length === 0) return new Map();
    const [members, catalogue] = await Promise.all([this.pool.members(unique), this.catalogue()]);
    return new Map(
      members.map(({ user, answers }) => {
        const examId = answers.exam?.exams[0]?.examId;
        return [
          user.id,
          {
            id: user.id,
            fullName: fullName(user),
            initials: initialsOf(user),
            avatarUrl: this.storage.publicUrlOrNull(user.photoKey),
            profession: professionOf(answers, catalogue),
            exam: examId ? (catalogue.exam(examId)?.name ?? '') : '',
            relationship: this.relationship(viewer, user.id),
          },
        ];
      }),
    );
  }

  /** A link that shows a private feed file; null when private storage isn't set up. */
  async fileUrl(key: string | null, contentType: string, now: Date): Promise<string | null> {
    if (!key || !this.storage.isPrivateConfigured()) return null;
    return this.storage.signedPrivateViewUrl(key, contentType, now);
  }
}
