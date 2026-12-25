import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../../common/utils/request-context';
import { PrismaService } from '../../../database/prisma.service';
import { CatalogueStatus, Prisma } from '../../../database/prisma/generated/client';
import { CatalogueStore } from '../../catalogue/catalogue-store.service';
import { CatalogueUsageService } from '../../catalogue/catalogue-usage.service';
import { countryName, isKnownCountry } from '../../catalogue/countries';
import type { AuthenticatedAdministrator } from '../../authentication/admin/admin-session.service';
import { AuditLogService, AuditOutcome } from '../audit-logs/audit-log.service';
import { ADMIN_CATALOGUE_AUDIT as AUDIT, slugify } from './admin-catalogue.constants';
import {
  catalogueDuplicate,
  catalogueInUse,
  catalogueInvalid,
  catalogueNotFound,
} from './admin-catalogue.errors';
import type {
  AdminCreateExamDto,
  AdminCreateLanguageDto,
  AdminCreateLevelDto,
  AdminCreateProfessionDto,
  AdminUpdateExamDto,
  AdminUpdateLevelDto,
  AdminUpdateProfessionDto,
} from './dto/admin-catalogue.dto';

export type ItemStatus = 'live' | 'hidden';

const EXAM_INCLUDE = { updatedBy: true, group: true } as const;

interface ExamDetailsInput {
  groupId?: string | null;
  organisation?: string;
  summary?: string;
  about?: string;
  covers?: string[];
  usualMonths?: number[];
}

/** The directory details given (left out: unchanged), months in ascending order. */
function examDetails(input: ExamDetailsInput): ExamDetailsInput {
  return {
    ...(input.groupId !== undefined ? { groupId: input.groupId || null } : {}),
    ...(input.organisation !== undefined ? { organisation: input.organisation } : {}),
    ...(input.summary !== undefined ? { summary: input.summary } : {}),
    ...(input.about !== undefined ? { about: input.about } : {}),
    ...(input.covers !== undefined ? { covers: [...input.covers] } : {}),
    ...(input.usualMonths !== undefined
      ? { usualMonths: [...input.usualMonths].sort((a, b) => a - b) }
      : {}),
  };
}

/** The directory details recorded in the audit log. */
function examAudit(e: {
  groupId: string | null;
  organisation: string;
  summary: string;
  about: string;
  covers: string[];
  usualMonths: number[];
}): Record<string, unknown> {
  return {
    groupId: e.groupId,
    organisation: e.organisation,
    summary: e.summary,
    about: e.about,
    covers: e.covers,
    usualMonths: e.usualMonths,
  };
}
export interface AdminExamView {
  id: string;
  name: string;
  countryCode: string;
  countryName: string;
  /** The category (profession group). */
  groupId: string | null;
  groupName: string | null;
  organisation: string;
  summary: string;
  about: string;
  covers: string[];
  usualMonths: number[];
  status: ItemStatus;
  candidates: number;
  updatedAt: string;
  updatedBy: { id: string; name: string } | null;
}
export interface AdminProfessionView {
  id: string;
  name: string;
  groupId: string;
  groupName: string;
  popular: boolean;
  status: ItemStatus;
  candidates: number;
  updatedAt: string;
}
export interface AdminLevelView {
  id: string;
  name: string;
  shortName: string;
  hint: string | null;
  position: number;
  status: ItemStatus;
  candidates: number;
}
export interface AdminGroupView {
  id: string;
  name: string;
  professions: number;
  exams: number;
  professionNames: string[];
  candidates: number;
}
export interface AdminLanguageView {
  code: string;
  name: string;
  status: ItemStatus;
  mainCandidates: number;
  otherCandidates: number;
}

const UNIQUE = 'P2002';
const isUnique = (e: unknown): boolean =>
  e instanceof Prisma.PrismaClientKnownRequestError && e.code === UNIQUE;
const status = (s: CatalogueStatus): ItemStatus => (s === CatalogueStatus.LIVE ? 'live' : 'hidden');
type Actor = AuthenticatedAdministrator;

/**
 * Admin changes to the exam catalogue, professions, profession groups, education levels
 * and languages. Every change is audited and reaches the webapp straight away.
 */
@Injectable()
export class AdminCatalogueListsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly store: CatalogueStore,
    private readonly usage: CatalogueUsageService,
    private readonly audit: AuditLogService,
  ) {}

  // ---------------------------------------------------------------- exams
  async listExams(): Promise<AdminExamView[]> {
    const [rows, usage] = await Promise.all([
      this.prisma.catalogueExam.findMany({
        include: EXAM_INCLUDE,
        orderBy: [{ countryCode: 'asc' }, { sortOrder: 'asc' }],
      }),
      this.usage.usage(),
    ]);
    return rows.map((e) => this.examView(e, usage.exams.get(e.id) ?? 0));
  }

  async createExam(
    input: AdminCreateExamDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminExamView> {
    this.assertCountry(input.countryCode);
    if (input.groupId) await this.assertGroup(input.groupId);
    const id = await this.freeId(
      `${input.countryCode.toLowerCase()}-${slugify(input.name)}`,
      (candidate) => this.prisma.catalogueExam.findUnique({ where: { id: candidate } }),
    );
    const max = await this.prisma.catalogueExam.aggregate({ _max: { sortOrder: true } });
    try {
      const exam = await this.prisma.catalogueExam.create({
        data: {
          id,
          name: input.name,
          countryCode: input.countryCode,
          ...examDetails(input),
          status: input.live === false ? CatalogueStatus.HIDDEN : CatalogueStatus.LIVE,
          sortOrder: (max._max.sortOrder ?? 0) + 1,
          updatedById: actor.id,
        },
        include: EXAM_INCLUDE,
      });
      await this.changed(AUDIT.examAdded, actor, context, {
        examId: id,
        name: input.name,
        countryCode: input.countryCode,
        ...examAudit(exam),
      });
      return this.examView(exam, 0);
    } catch (e: unknown) {
      if (isUnique(e))
        throw catalogueDuplicate(
          'name',
          `${input.name} is already in the list for ${countryName(input.countryCode)}.`,
        );
      throw e;
    }
  }

  async updateExam(
    id: string,
    input: AdminUpdateExamDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminExamView> {
    const current = await this.prisma.catalogueExam.findUnique({ where: { id } });
    if (!current) throw catalogueNotFound('exam');
    if (input.countryCode) this.assertCountry(input.countryCode);
    if (input.groupId) await this.assertGroup(input.groupId);
    try {
      const exam = await this.prisma.catalogueExam.update({
        where: { id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.countryCode ? { countryCode: input.countryCode } : {}),
          ...examDetails(input),
          updatedById: actor.id,
        },
        include: EXAM_INCLUDE,
      });
      await this.changed(AUDIT.examEdited, actor, context, {
        examId: id,
        from: { name: current.name, countryCode: current.countryCode, ...examAudit(current) },
        to: { name: exam.name, countryCode: exam.countryCode, ...examAudit(exam) },
      });
      return this.examView(exam, await this.examUse(id));
    } catch (e: unknown) {
      if (isUnique(e))
        throw catalogueDuplicate(
          'name',
          `${input.name ?? current.name} is already in the list for ${countryName(input.countryCode ?? current.countryCode)}.`,
        );
      throw e;
    }
  }

  async setExamStatus(
    id: string,
    live: boolean,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminExamView> {
    const exam = await this.prisma.catalogueExam
      .update({
        where: { id },
        data: {
          status: live ? CatalogueStatus.LIVE : CatalogueStatus.HIDDEN,
          updatedById: actor.id,
        },
        include: EXAM_INCLUDE,
      })
      .catch((e: unknown) => {
        throw this.notFoundOr(e, 'exam');
      });
    await this.changed(live ? AUDIT.examShown : AUDIT.examHidden, actor, context, { examId: id });
    return this.examView(exam, await this.examUse(id));
  }

  async deleteExam(id: string, actor: Actor, context: RequestContext): Promise<void> {
    const exam = await this.prisma.catalogueExam.findUnique({ where: { id } });
    if (!exam) throw catalogueNotFound('exam');
    const used = (await this.usage.usage({ fresh: true })).exams.get(id) ?? 0;
    if (used > 0)
      throw catalogueInUse(
        `${used.toLocaleString('en-GB')} candidates have chosen ${exam.name}. Hide it instead.`,
        { candidates: used },
      );
    const resources = await this.prisma.resource.count({ where: { examId: id } });
    if (resources > 0)
      throw catalogueInUse(
        `${exam.name} has ${resources.toLocaleString('en-GB')} resources in the Resource library. Hide it instead.`,
        { resources },
      );
    await this.prisma.catalogueExam.delete({ where: { id } });
    await this.changed(AUDIT.examDeleted, actor, context, { examId: id, name: exam.name });
  }

  private async examUse(id: string): Promise<number> {
    return (await this.usage.usage()).exams.get(id) ?? 0;
  }

  private examView(
    e: {
      id: string;
      name: string;
      countryCode: string;
      groupId: string | null;
      group: { name: string } | null;
      organisation: string;
      summary: string;
      about: string;
      covers: string[];
      usualMonths: number[];
      status: CatalogueStatus;
      updatedAt: Date;
      updatedBy: { id: string; firstName: string; lastName: string } | null;
    },
    candidates: number,
  ): AdminExamView {
    return {
      id: e.id,
      name: e.name,
      countryCode: e.countryCode,
      countryName: countryName(e.countryCode),
      groupId: e.groupId,
      groupName: e.group?.name ?? null,
      organisation: e.organisation,
      summary: e.summary,
      about: e.about,
      covers: [...e.covers],
      usualMonths: [...e.usualMonths].sort((a, b) => a - b),
      status: status(e.status),
      candidates,
      updatedAt: e.updatedAt.toISOString(),
      updatedBy: e.updatedBy
        ? { id: e.updatedBy.id, name: `${e.updatedBy.firstName} ${e.updatedBy.lastName}` }
        : null,
    };
  }

  // ---------------------------------------------------------------- professions
  async listProfessions(): Promise<AdminProfessionView[]> {
    const [rows, usage] = await Promise.all([
      this.prisma.catalogueProfession.findMany({
        include: { group: true },
        orderBy: { sortOrder: 'asc' },
      }),
      this.usage.usage(),
    ]);
    return rows.map((p) => this.professionView(p, usage.professions.get(p.id) ?? 0));
  }

  async createProfession(
    input: AdminCreateProfessionDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminProfessionView> {
    await this.assertGroup(input.groupId);
    const id = await this.freeId(slugify(input.name), (c) =>
      this.prisma.catalogueProfession.findUnique({ where: { id: c } }),
    );
    const max = await this.prisma.catalogueProfession.aggregate({ _max: { sortOrder: true } });
    try {
      const p = await this.prisma.catalogueProfession.create({
        data: {
          id,
          name: input.name,
          groupId: input.groupId,
          popular: input.popular ?? false,
          sortOrder: (max._max.sortOrder ?? 0) + 1,
          updatedById: actor.id,
        },
        include: { group: true },
      });
      await this.changed(AUDIT.professionAdded, actor, context, {
        professionId: id,
        name: input.name,
      });
      return this.professionView(p, 0);
    } catch (e: unknown) {
      if (isUnique(e)) throw catalogueDuplicate('name', `${input.name} is already in the list.`);
      throw e;
    }
  }

  async updateProfession(
    id: string,
    input: AdminUpdateProfessionDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminProfessionView> {
    const current = await this.prisma.catalogueProfession.findUnique({ where: { id } });
    if (!current) throw catalogueNotFound('profession');
    if (input.groupId) await this.assertGroup(input.groupId);
    try {
      const p = await this.prisma.catalogueProfession.update({
        where: { id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.groupId ? { groupId: input.groupId } : {}),
          ...(input.popular !== undefined ? { popular: input.popular } : {}),
          updatedById: actor.id,
        },
        include: { group: true },
      });
      await this.changed(AUDIT.professionEdited, actor, context, {
        professionId: id,
        changes: input,
      });
      return this.professionView(p, (await this.usage.usage()).professions.get(id) ?? 0);
    } catch (e: unknown) {
      if (isUnique(e))
        throw catalogueDuplicate('name', `${input.name ?? current.name} is already in the list.`);
      throw e;
    }
  }

  async setProfessionStatus(
    id: string,
    live: boolean,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminProfessionView> {
    const p = await this.prisma.catalogueProfession
      .update({
        where: { id },
        data: {
          status: live ? CatalogueStatus.LIVE : CatalogueStatus.HIDDEN,
          updatedById: actor.id,
        },
        include: { group: true },
      })
      .catch((e: unknown) => {
        throw this.notFoundOr(e, 'profession');
      });
    await this.changed(live ? AUDIT.professionShown : AUDIT.professionHidden, actor, context, {
      professionId: id,
    });
    return this.professionView(p, (await this.usage.usage()).professions.get(id) ?? 0);
  }

  async deleteProfession(id: string, actor: Actor, context: RequestContext): Promise<void> {
    const p = await this.prisma.catalogueProfession.findUnique({ where: { id } });
    if (!p) throw catalogueNotFound('profession');
    const used = (await this.usage.usage({ fresh: true })).professions.get(id) ?? 0;
    if (used > 0)
      throw catalogueInUse(
        `${used.toLocaleString('en-GB')} candidates have ${p.name}. Hide it instead.`,
        { candidates: used },
      );
    await this.prisma.catalogueProfession.delete({ where: { id } });
    await this.changed(AUDIT.professionDeleted, actor, context, { professionId: id, name: p.name });
  }

  private professionView(
    p: {
      id: string;
      name: string;
      groupId: string;
      popular: boolean;
      status: CatalogueStatus;
      updatedAt: Date;
      group: { name: string };
    },
    candidates: number,
  ): AdminProfessionView {
    return {
      id: p.id,
      name: p.name,
      groupId: p.groupId,
      groupName: p.group.name,
      popular: p.popular,
      status: status(p.status),
      candidates,
      updatedAt: p.updatedAt.toISOString(),
    };
  }

  // ---------------------------------------------------------------- groups
  async listGroups(): Promise<AdminGroupView[]> {
    const [groups, usage] = await Promise.all([
      this.prisma.catalogueProfessionGroup.findMany({
        include: {
          professions: { orderBy: { sortOrder: 'asc' } },
          _count: { select: { exams: true } },
        },
        orderBy: { sortOrder: 'asc' },
      }),
      this.usage.usage(),
    ]);
    return groups.map((g) => ({
      id: g.id,
      name: g.name,
      professions: g.professions.length,
      exams: g._count.exams,
      professionNames: g.professions.slice(0, 3).map((p) => p.name),
      candidates: g.professions.reduce((n, p) => n + (usage.professions.get(p.id) ?? 0), 0),
    }));
  }

  async createGroup(name: string, actor: Actor, context: RequestContext): Promise<AdminGroupView> {
    const id = await this.freeId(slugify(name), (c) =>
      this.prisma.catalogueProfessionGroup.findUnique({ where: { id: c } }),
    );
    const max = await this.prisma.catalogueProfessionGroup.aggregate({ _max: { sortOrder: true } });
    try {
      const g = await this.prisma.catalogueProfessionGroup.create({
        data: { id, name, sortOrder: (max._max.sortOrder ?? 0) + 1 },
      });
      await this.changed(AUDIT.groupAdded, actor, context, { groupId: id, name });
      return {
        id: g.id,
        name: g.name,
        professions: 0,
        exams: 0,
        professionNames: [],
        candidates: 0,
      };
    } catch (e: unknown) {
      if (isUnique(e)) throw catalogueDuplicate('name', `${name} is already a group.`);
      throw e;
    }
  }

  async renameGroup(
    id: string,
    name: string,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminGroupView> {
    const current = await this.prisma.catalogueProfessionGroup.findUnique({ where: { id } });
    if (!current) throw catalogueNotFound('group');
    try {
      await this.prisma.catalogueProfessionGroup.update({ where: { id }, data: { name } });
    } catch (e: unknown) {
      if (isUnique(e)) throw catalogueDuplicate('name', `${name} is already a group.`);
      throw e;
    }
    await this.changed(AUDIT.groupRenamed, actor, context, {
      groupId: id,
      from: current.name,
      to: name,
    });
    const view = (await this.listGroups()).find((g) => g.id === id);
    if (!view) throw catalogueNotFound('group');
    return view;
  }

  async deleteGroup(id: string, actor: Actor, context: RequestContext): Promise<void> {
    const g = await this.prisma.catalogueProfessionGroup.findUnique({
      where: { id },
      include: { _count: { select: { professions: true, exams: true, resources: true } } },
    });
    if (!g) throw catalogueNotFound('group');
    if (g._count.professions > 0)
      throw catalogueInUse(
        `${g.name} has ${g._count.professions} professions. Move them to another group first.`,
        { professions: g._count.professions },
      );
    if (g._count.exams > 0)
      throw catalogueInUse(
        `${g.name} is the category of ${g._count.exams} exams. Give them another category first.`,
        { exams: g._count.exams },
      );
    if (g._count.resources > 0)
      throw catalogueInUse(
        `${g.name} has ${g._count.resources} resources in the Resource library. Remove them first.`,
        { resources: g._count.resources },
      );
    await this.prisma.catalogueProfessionGroup.delete({ where: { id } });
    await this.changed(AUDIT.groupDeleted, actor, context, { groupId: id, name: g.name });
  }

  // ---------------------------------------------------------------- education levels
  async listLevels(): Promise<AdminLevelView[]> {
    const [rows, usage] = await Promise.all([
      this.prisma.catalogueEducationLevel.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.usage.usage(),
    ]);
    return rows.map((l, i) => ({
      id: l.id,
      name: l.name,
      shortName: l.shortName,
      hint: l.hint,
      position: i + 1,
      status: status(l.status),
      candidates: usage.levels.get(l.id) ?? 0,
    }));
  }

  async createLevel(
    input: AdminCreateLevelDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminLevelView> {
    const id = await this.freeId(slugify(input.name), (c) =>
      this.prisma.catalogueEducationLevel.findUnique({ where: { id: c } }),
    );
    const max = await this.prisma.catalogueEducationLevel.aggregate({ _max: { sortOrder: true } });
    try {
      await this.prisma.catalogueEducationLevel.create({
        data: {
          id,
          name: input.name,
          shortName: input.shortName,
          hint: input.hint || null,
          sortOrder: (max._max.sortOrder ?? 0) + 1,
        },
      });
    } catch (e: unknown) {
      if (isUnique(e)) throw catalogueDuplicate('name', `${input.name} is already a level.`);
      throw e;
    }
    await this.changed(AUDIT.levelAdded, actor, context, { levelId: id, name: input.name });
    return this.levelView(id);
  }

  async updateLevel(
    id: string,
    input: AdminUpdateLevelDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminLevelView> {
    const current = await this.prisma.catalogueEducationLevel.findUnique({ where: { id } });
    if (!current) throw catalogueNotFound('education level');
    try {
      await this.prisma.catalogueEducationLevel.update({
        where: { id },
        data: {
          ...(input.name ? { name: input.name } : {}),
          ...(input.shortName ? { shortName: input.shortName } : {}),
          ...(input.hint !== undefined ? { hint: input.hint || null } : {}),
        },
      });
    } catch (e: unknown) {
      if (isUnique(e))
        throw catalogueDuplicate('name', `${input.name ?? current.name} is already a level.`);
      throw e;
    }
    await this.changed(AUDIT.levelEdited, actor, context, { levelId: id, changes: input });
    return this.levelView(id);
  }

  /** `ids` must list every level exactly once. */
  async reorderLevels(
    ids: readonly string[],
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminLevelView[]> {
    const existing = await this.prisma.catalogueEducationLevel.findMany({ select: { id: true } });
    const known = new Set(existing.map((l) => l.id));
    if (
      ids.length !== known.size ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !known.has(id))
    ) {
      throw catalogueInvalid(
        'ids',
        'mustListEveryLevel',
        'List every education level exactly once.',
      );
    }
    await this.prisma.$transaction(
      ids.map((id, i) =>
        this.prisma.catalogueEducationLevel.update({ where: { id }, data: { sortOrder: i } }),
      ),
    );
    await this.changed(AUDIT.levelsReordered, actor, context, { order: ids });
    return this.listLevels();
  }

  async deleteLevel(id: string, actor: Actor, context: RequestContext): Promise<void> {
    const l = await this.prisma.catalogueEducationLevel.findUnique({ where: { id } });
    if (!l) throw catalogueNotFound('education level');
    const used = (await this.usage.usage({ fresh: true })).levels.get(id) ?? 0;
    if (used > 0)
      throw catalogueInUse(
        `${used.toLocaleString('en-GB')} candidates have ${l.name}. Rename it instead.`,
        { candidates: used },
      );
    await this.prisma.catalogueEducationLevel.delete({ where: { id } });
    await this.changed(AUDIT.levelDeleted, actor, context, { levelId: id, name: l.name });
  }

  private async levelView(id: string): Promise<AdminLevelView> {
    const view = (await this.listLevels()).find((l) => l.id === id);
    if (!view) throw catalogueNotFound('education level');
    return view;
  }

  // ---------------------------------------------------------------- languages
  async listLanguages(): Promise<AdminLanguageView[]> {
    const [rows, usage] = await Promise.all([
      this.prisma.catalogueLanguage.findMany({ orderBy: { sortOrder: 'asc' } }),
      this.usage.usage(),
    ]);
    return rows.map((l) => ({
      code: l.code,
      name: l.name,
      status: status(l.status),
      mainCandidates: usage.mainLanguages.get(l.code) ?? 0,
      otherCandidates: usage.otherLanguages.get(l.code) ?? 0,
    }));
  }

  async createLanguage(
    input: AdminCreateLanguageDto,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminLanguageView> {
    if (await this.prisma.catalogueLanguage.findUnique({ where: { code: input.code } }))
      throw catalogueDuplicate('code', `The code “${input.code}” is already used.`);
    const max = await this.prisma.catalogueLanguage.aggregate({ _max: { sortOrder: true } });
    try {
      await this.prisma.catalogueLanguage.create({
        data: { code: input.code, name: input.name, sortOrder: (max._max.sortOrder ?? 0) + 1 },
      });
    } catch (e: unknown) {
      if (isUnique(e)) throw catalogueDuplicate('name', `${input.name} is already in the list.`);
      throw e;
    }
    await this.changed(AUDIT.languageAdded, actor, context, { code: input.code, name: input.name });
    return this.languageView(input.code);
  }

  async renameLanguage(
    code: string,
    name: string,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminLanguageView> {
    if (!(await this.prisma.catalogueLanguage.findUnique({ where: { code } })))
      throw catalogueNotFound('language');
    try {
      await this.prisma.catalogueLanguage.update({ where: { code }, data: { name } });
    } catch (e: unknown) {
      if (isUnique(e)) throw catalogueDuplicate('name', `${name} is already in the list.`);
      throw e;
    }
    await this.changed(AUDIT.languageEdited, actor, context, { code, name });
    return this.languageView(code);
  }

  async setLanguageStatus(
    code: string,
    live: boolean,
    actor: Actor,
    context: RequestContext,
  ): Promise<AdminLanguageView> {
    await this.prisma.catalogueLanguage
      .update({
        where: { code },
        data: { status: live ? CatalogueStatus.LIVE : CatalogueStatus.HIDDEN },
      })
      .catch((e: unknown) => {
        throw this.notFoundOr(e, 'language');
      });
    await this.changed(live ? AUDIT.languageShown : AUDIT.languageHidden, actor, context, { code });
    return this.languageView(code);
  }

  private async languageView(code: string): Promise<AdminLanguageView> {
    const view = (await this.listLanguages()).find((l) => l.code === code);
    if (!view) throw catalogueNotFound('language');
    return view;
  }

  // ---------------------------------------------------------------- helpers
  private assertCountry(code: string): void {
    if (!isKnownCountry(code))
      throw catalogueInvalid('countryCode', 'unknownCountry', 'Choose a country from the list.');
  }

  private async assertGroup(groupId: string): Promise<void> {
    if (!(await this.prisma.catalogueProfessionGroup.findUnique({ where: { id: groupId } })))
      throw catalogueInvalid('groupId', 'unknownGroup', 'Choose a group from the list.');
  }

  /** `base`, or `base-2`, `base-3`… when taken (ids are kept forever once used in answers). */
  private async freeId(base: string, exists: (id: string) => Promise<unknown>): Promise<string> {
    for (let n = 1; n < 100; n += 1) {
      const id = n === 1 ? base : `${base}-${n}`;
      if (!(await exists(id))) return id;
    }
    return `${base}-${Date.now()}`;
  }

  private notFoundOr(e: unknown, what: string): unknown {
    return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2025'
      ? catalogueNotFound(what)
      : e;
  }

  /** Audit the change and serve the new catalogue straight away. */
  private async changed(
    action: string,
    actor: Actor,
    context: RequestContext,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    this.store.invalidate();
    await this.audit.recordSafely({
      action,
      outcome: AuditOutcome.SUCCESS,
      administratorId: actor.id,
      email: actor.email,
      context,
      metadata: metadata as Prisma.InputJsonObject,
    });
  }
}
