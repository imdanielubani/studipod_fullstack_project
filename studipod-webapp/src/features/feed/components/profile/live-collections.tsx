'use client';

import { useMemo, useState } from 'react';

import { toCollection, useCollectionsQuery } from '../../hooks/use-collection-queries';
import { ME_ID } from '../../lib/sample-feed';
import { CollectionEditor } from './collection-editor';
import { CollectionsRow } from './profile-collections';

/**
 * A profile's collections from the API. Your own profile shows every one of yours and New;
 * someone else's shows only those with posts you may see, and nothing while it loads.
 */
export function LiveCollectionsRow({ personId }: { personId: string }) {
  const isMine = personId === ME_ID;
  const query = useCollectionsQuery(personId);
  const [isCreating, setIsCreating] = useState(false);
  const collections = useMemo(() => (query.data ?? []).map(toCollection), [query.data]);
  // Others: nothing until there is something to show. Yours: New waits for the list too, so
  // it doesn't jump when your collections arrive.
  if (!query.data) return null;
  return (
    <>
      <CollectionsRow
        personId={personId}
        collections={collections}
        {...(isMine ? { onAdd: () => setIsCreating(true) } : {})}
      />
      {isMine ? (
        <CollectionEditor
          target={isCreating ? 'create' : null}
          onClose={() => setIsCreating(false)}
        />
      ) : null}
    </>
  );
}
