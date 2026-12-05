'use client';

import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';

import type {
  AddFromRequestInput,
  CatalogueApi,
  DeclineRequestInput,
  ExamInput,
  LevelInput,
  MatchRequestInput,
  ProfessionInput,
  RegionInput,
  RequestListStatus,
} from './contract';
import { loadCatalogueApi } from './index';

/** Query keys for the catalogue screens. */
export const catalogueKeys = {
  all: ['catalogue'] as const,
  exams: () => [...catalogueKeys.all, 'exams'] as const,
  professions: () => [...catalogueKeys.all, 'professions'] as const,
  levels: () => [...catalogueKeys.all, 'education-levels'] as const,
  groups: () => [...catalogueKeys.all, 'profession-groups'] as const,
  languages: () => [...catalogueKeys.all, 'languages'] as const,
  countries: () => [...catalogueKeys.all, 'countries'] as const,
  regions: (countryCode: string) => [...catalogueKeys.all, 'regions', countryCode] as const,
  requests: () => [...catalogueKeys.all, 'requests'] as const,
  requestList: (status: RequestListStatus) => [...catalogueKeys.requests(), status] as const,
  requestCounts: () => [...catalogueKeys.requests(), 'counts'] as const,
};

function useCatalogueQuery<T>(
  queryKey: QueryKey,
  run: (api: CatalogueApi) => Promise<T>,
  enabled = true,
) {
  return useQuery({ queryKey, queryFn: async () => run(await loadCatalogueApi()), enabled });
}

export const useExams = () => useCatalogueQuery(catalogueKeys.exams(), (api) => api.listExams());
export const useProfessions = () =>
  useCatalogueQuery(catalogueKeys.professions(), (api) => api.listProfessions());
export const useEducationLevels = () =>
  useCatalogueQuery(catalogueKeys.levels(), (api) => api.listLevels());
export const useProfessionGroups = () =>
  useCatalogueQuery(catalogueKeys.groups(), (api) => api.listGroups());
export const useLanguages = () =>
  useCatalogueQuery(catalogueKeys.languages(), (api) => api.listLanguages());
export const useCountries = () =>
  useCatalogueQuery(catalogueKeys.countries(), (api) => api.listCountries());
export const useRegions = (countryCode: string | null) =>
  useCatalogueQuery(
    catalogueKeys.regions(countryCode ?? ''),
    (api) => api.listRegions(countryCode ?? ''),
    Boolean(countryCode),
  );
export const useRequests = (status: RequestListStatus) =>
  useCatalogueQuery(catalogueKeys.requestList(status), (api) => api.listRequests(status));
export const useRequestCounts = (enabled = true) =>
  useCatalogueQuery(catalogueKeys.requestCounts(), (api) => api.requestCounts(), enabled);

/** A change, then a refresh of every list it can affect (counts included). */
function useCatalogueMutation<TVars, TResult>(
  run: (api: CatalogueApi, vars: TVars) => Promise<TResult>,
  affected: (vars: TVars) => ReadonlyArray<QueryKey>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars) => run(await loadCatalogueApi(), vars),
    onSettled: (_result, _error, vars) =>
      Promise.all(affected(vars).map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
}

// Groups are the exams' categories: each shows its exam count, each exam its group's name.
const examLists = () => [catalogueKeys.exams(), catalogueKeys.countries(), catalogueKeys.groups()];
const professionLists = () => [catalogueKeys.professions(), catalogueKeys.groups()];
const groupLists = () => [...professionLists(), catalogueKeys.exams()];

export const useCreateExam = () =>
  useCatalogueMutation((api, input: ExamInput) => api.createExam(input), examLists);
export const useUpdateExam = () =>
  useCatalogueMutation(
    (api, { id, ...input }: { id: string } & Partial<Omit<ExamInput, 'live'>>) =>
      api.updateExam(id, input),
    examLists,
  );
export const useSetExamLive = () =>
  useCatalogueMutation(
    (api, { id, live }: { id: string; live: boolean }) => api.setExamLive(id, live),
    examLists,
  );
export const useDeleteExam = () =>
  useCatalogueMutation((api, id: string) => api.deleteExam(id), examLists);

export const useCreateProfession = () =>
  useCatalogueMutation(
    (api, input: ProfessionInput) => api.createProfession(input),
    professionLists,
  );
export const useUpdateProfession = () =>
  useCatalogueMutation(
    (api, { id, ...input }: { id: string } & Partial<ProfessionInput>) =>
      api.updateProfession(id, input),
    professionLists,
  );
export const useSetProfessionLive = () =>
  useCatalogueMutation(
    (api, { id, live }: { id: string; live: boolean }) => api.setProfessionLive(id, live),
    professionLists,
  );
export const useDeleteProfession = () =>
  useCatalogueMutation((api, id: string) => api.deleteProfession(id), professionLists);

const levelLists = () => [catalogueKeys.levels()];
export const useCreateLevel = () =>
  useCatalogueMutation((api, input: LevelInput) => api.createLevel(input), levelLists);
export const useUpdateLevel = () =>
  useCatalogueMutation(
    (api, { id, ...input }: { id: string } & Partial<LevelInput>) => api.updateLevel(id, input),
    levelLists,
  );
export const useReorderLevels = () => {
  const queryClient = useQueryClient();
  const mutation = useCatalogueMutation(
    (api, ids: ReadonlyArray<string>) => api.reorderLevels(ids),
    levelLists,
  );
  return {
    ...mutation,
    /** Shows the new order at once; the refresh afterwards puts back the saved one on failure. */
    reorder: (ids: ReadonlyArray<string>) => {
      queryClient.setQueryData<Awaited<ReturnType<CatalogueApi['listLevels']>>>(
        catalogueKeys.levels(),
        (levels) =>
          levels &&
          ids.flatMap((id, index) => {
            const level = levels.find((item) => item.id === id);
            return level ? [{ ...level, position: index + 1 }] : [];
          }),
      );
      return mutation.mutateAsync(ids);
    },
  };
};
export const useDeleteLevel = () =>
  useCatalogueMutation((api, id: string) => api.deleteLevel(id), levelLists);

export const useCreateGroup = () =>
  useCatalogueMutation((api, name: string) => api.createGroup(name), groupLists);
export const useRenameGroup = () =>
  useCatalogueMutation(
    (api, { id, name }: { id: string; name: string }) => api.renameGroup(id, name),
    groupLists,
  );
export const useDeleteGroup = () =>
  useCatalogueMutation((api, id: string) => api.deleteGroup(id), groupLists);

const languageLists = () => [catalogueKeys.languages()];
export const useCreateLanguage = () =>
  useCatalogueMutation(
    (api, input: { code: string; name: string }) => api.createLanguage(input),
    languageLists,
  );
export const useRenameLanguage = () =>
  useCatalogueMutation(
    (api, { code, name }: { code: string; name: string }) => api.renameLanguage(code, name),
    languageLists,
  );
export const useSetLanguageLive = () =>
  useCatalogueMutation(
    (api, { code, live }: { code: string; live: boolean }) => api.setLanguageLive(code, live),
    languageLists,
  );

export const useSetCountryHidden = () =>
  useCatalogueMutation(
    (api, { code, hidden }: { code: string; hidden: boolean }) =>
      api.setCountryHidden(code, hidden),
    () => [catalogueKeys.countries()],
  );
const regionLists = (countryCode: string) => [
  catalogueKeys.regions(countryCode),
  catalogueKeys.countries(),
];
export const useCreateRegion = () =>
  useCatalogueMutation(
    (api, { countryCode, ...input }: { countryCode: string } & RegionInput) =>
      api.createRegion(countryCode, input),
    ({ countryCode }) => regionLists(countryCode),
  );
export const useUpdateRegion = () =>
  useCatalogueMutation(
    (
      api,
      {
        id,
        countryCode: _countryCode,
        ...input
      }: { id: string; countryCode: string } & Partial<RegionInput>,
    ) => api.updateRegion(id, input),
    ({ countryCode }) => regionLists(countryCode),
  );
export const useDeleteRegion = () =>
  useCatalogueMutation(
    (api, { id }: { id: string; countryCode: string }) => api.deleteRegion(id),
    ({ countryCode }) => regionLists(countryCode),
  );

/** Resolving a request changes the queue, its counts and the list the item went into. */
const requestLists = () => [
  catalogueKeys.requests(),
  catalogueKeys.exams(),
  catalogueKeys.countries(),
  catalogueKeys.professions(),
  catalogueKeys.groups(),
];
export const useAddRequest = () =>
  useCatalogueMutation(
    (api, { id, ...input }: { id: string } & AddFromRequestInput) => api.addRequest(id, input),
    requestLists,
  );
export const useMatchRequest = () =>
  useCatalogueMutation(
    (api, { id, ...input }: { id: string } & MatchRequestInput) => api.matchRequest(id, input),
    requestLists,
  );
export const useDeclineRequest = () =>
  useCatalogueMutation(
    (api, { id, ...input }: { id: string } & DeclineRequestInput) => api.declineRequest(id, input),
    () => [catalogueKeys.requests()],
  );
