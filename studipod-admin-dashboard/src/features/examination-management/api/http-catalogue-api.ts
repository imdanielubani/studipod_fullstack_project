import { z } from 'zod';

import type { HttpClient } from '@/services/http/http-client';

import {
  CATALOGUE_ENDPOINTS as E,
  countrySchema,
  examSchema,
  groupSchema,
  languageSchema,
  levelSchema,
  professionSchema,
  regionSchema,
  requestCountsSchema,
  requestSchema,
  type CatalogueApi,
} from './contract';

const list = <T extends z.ZodType>(item: T) => z.array(item);

/** CatalogueApi backed by the Studipod REST API. Every call carries the access token. */
export function createHttpCatalogueApi(http: HttpClient): CatalogueApi {
  const get = <T extends z.ZodType>(path: string, schema: T) =>
    http.request(path, { authenticated: true, schema });
  const send = <T extends z.ZodType>(
    method: 'POST' | 'PATCH' | 'PUT',
    path: string,
    schema: T,
    body?: unknown,
  ) => http.request(path, { method, authenticated: true, body, schema });
  const remove = (path: string) => http.request(path, { method: 'DELETE', authenticated: true });

  return {
    listExams: () => get(E.exams, list(examSchema)),
    createExam: (input) => send('POST', E.exams, examSchema, input),
    updateExam: (id, input) => send('PATCH', E.exam(id), examSchema, input),
    setExamLive: (id, live) => send('POST', live ? E.examShow(id) : E.examHide(id), examSchema),
    deleteExam: (id) => remove(E.exam(id)),

    listProfessions: () => get(E.professions, list(professionSchema)),
    createProfession: (input) => send('POST', E.professions, professionSchema, input),
    updateProfession: (id, input) => send('PATCH', E.profession(id), professionSchema, input),
    setProfessionLive: (id, live) =>
      send('POST', live ? E.professionShow(id) : E.professionHide(id), professionSchema),
    deleteProfession: (id) => remove(E.profession(id)),

    listLevels: () => get(E.levels, list(levelSchema)),
    createLevel: (input) => send('POST', E.levels, levelSchema, input),
    updateLevel: (id, input) => send('PATCH', E.level(id), levelSchema, input),
    reorderLevels: (ids) => send('PUT', E.levelOrder, list(levelSchema), { ids }),
    deleteLevel: (id) => remove(E.level(id)),

    listGroups: () => get(E.groups, list(groupSchema)),
    createGroup: (name) => send('POST', E.groups, groupSchema, { name }),
    renameGroup: (id, name) => send('PATCH', E.group(id), groupSchema, { name }),
    deleteGroup: (id) => remove(E.group(id)),

    listLanguages: () => get(E.languages, list(languageSchema)),
    createLanguage: (input) => send('POST', E.languages, languageSchema, input),
    renameLanguage: (code, name) => send('PATCH', E.language(code), languageSchema, { name }),
    setLanguageLive: (code, live) =>
      send('POST', live ? E.languageShow(code) : E.languageHide(code), languageSchema),

    listCountries: () => get(E.countries, list(countrySchema)),
    setCountryHidden: (code, hidden) =>
      send('POST', hidden ? E.countryHide(code) : E.countryShow(code), countrySchema),
    listRegions: (code) => get(E.countryRegions(code), list(regionSchema)),
    createRegion: (code, input) => send('POST', E.countryRegions(code), regionSchema, input),
    updateRegion: (id, input) => send('PATCH', E.region(id), regionSchema, input),
    deleteRegion: (id) => remove(E.region(id)),

    listRequests: (status) => get(E.requests(status), list(requestSchema)),
    requestCounts: () => get(E.requestCounts, requestCountsSchema),
    addRequest: (id, input) => send('POST', E.requestAdd(id), requestSchema, input),
    matchRequest: (id, input) => send('POST', E.requestMatch(id), requestSchema, input),
    declineRequest: (id, input) => send('POST', E.requestDecline(id), requestSchema, input),
  };
}
