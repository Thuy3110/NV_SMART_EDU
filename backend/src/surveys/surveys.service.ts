import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSurveyFormDto } from './dto/create-survey-form.dto';
import { CreateDashboardSurveyFormDto } from './dto/create-dashboard-survey-form.dto';
import { UpdateSurveyDashboardSettingDto } from './dto/update-survey-dashboard-setting.dto';
import { UpdateDashboardSurveyFormDto } from './dto/update-dashboard-survey-form.dto';
import { UpdateSurveyQuestionsDto } from './dto/update-survey-questions.dto';
import { UpdateSurveyFormDto } from './dto/update-survey-form.dto';

@Injectable()
export class SurveysService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll() {
    const [forms, dashboardForms] = await Promise.all([
      this.prisma.surveyForm.findMany({
        orderBy: [{ year: 'desc' }, { id: 'desc' }],
        include: { _count: { select: { questions: true, responses: true } } },
      }),
      this.prisma.dashboardSurveyForm.findMany({
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        include: {
          _count: { select: { questions: true, responses: true } },
        },
      }),
    ]);

    return [
      ...forms.map(({ _count, ...survey }) => ({
        ...survey,
        source: 'standard' as const,
        sourceId: survey.id,
        questionCount: _count.questions,
        responseCount: _count.responses,
      })),
      ...dashboardForms.map(({ _count, ...form }) => ({
        id: -form.id,
        sourceId: form.id,
        source: 'dashboard' as const,
        year: form.createdAt.getFullYear().toString(),
        code: form.code,
        title: form.title,
        description: form.description,
        isCdr: form.isCdr,
        link: `/surveys/dashboard/forms/${form.id}`,
        level: 'Dashboard',
        enabled: form.enabled,
        legacyLink: '',
        menu: 'main',
        classes: '',
        createdAt: form.createdAt,
        updatedAt: form.updatedAt,
        questionCount: _count.questions,
        responseCount: _count.responses,
      })),
    ].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  }

  async getDashboard() {
    const [
      standardForms,
      dashboardForms,
      standardResponseCount,
      dashboardResponseCount,
      standardQuestionCount,
      dashboardQuestionCount,
      setting,
    ] = await Promise.all([
      this.prisma.surveyForm.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          _count: {
            select: { questions: true, responses: true },
          },
        },
      }),
      this.prisma.dashboardSurveyForm.findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          _count: {
            select: { questions: true, responses: true },
          },
        },
      }),
      this.prisma.surveyResponse.count(),
      this.prisma.dashboardSurveyResponse.count(),
      this.prisma.surveyQuestion.count(),
      this.prisma.dashboardSurveyQuestion.count(),
      this.prisma.surveyDashboardSetting.upsert({
        where: { id: 1 },
        create: { id: 1 },
        update: {},
      }),
    ]);

    const mergedForms = [
      ...standardForms.map(({ _count, ...form }) => ({
        id: form.id,
        code: form.code,
        title: form.title,
        description: form.description,
        isCdr: form.isCdr,
        enabled: form.enabled,
        createdAt: form.createdAt,
        updatedAt: form.updatedAt,
        questionCount: _count.questions,
        responseCount: _count.responses,
      })),
      ...dashboardForms.map(({ _count, ...form }) => ({
        ...form,
        questionCount: _count.questions,
        responseCount: _count.responses,
      })),
    ].sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

    return {
      totalForms: mergedForms.length,
      activeForms: mergedForms.filter((f) => f.enabled).length,
      responseCount: standardResponseCount + dashboardResponseCount,
      questionCount: standardQuestionCount + dashboardQuestionCount,
      cdrConversion: setting.cdrConversion,
      recentForms: mergedForms.slice(0, 5),
    };
  }

  updateDashboardSettings(dto: UpdateSurveyDashboardSettingDto) {
    return this.prisma.surveyDashboardSetting.upsert({
      where: { id: 1 },
      create: { id: 1, cdrConversion: dto.cdrConversion },
      update: { cdrConversion: dto.cdrConversion },
    });
  }

  findDashboardForms() {
    return this.prisma.dashboardSurveyForm
      .findMany({
        orderBy: { updatedAt: 'desc' },
        include: {
          _count: {
            select: { questions: true, responses: true },
          },
        },
      })
      .then((forms) =>
        forms.map(({ _count, ...form }) => ({
          ...form,
          questionCount: _count.questions,
          responseCount: _count.responses,
        })),
      );
  }

  async createDashboardForm(dto: CreateDashboardSurveyFormDto) {
    try {
      return await this.prisma.dashboardSurveyForm.create({
        data: {
          code: dto.code.trim(),
          title: dto.title.trim(),
          description: dto.description?.trim() ?? '',
          isCdr: dto.isCdr ?? false,
          enabled: dto.enabled ?? true,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Mã phiếu Dashboard đã tồn tại.');
      }
      throw error;
    }
  }

  async updateDashboardForm(id: number, dto: UpdateDashboardSurveyFormDto) {
    await this.ensureDashboardFormExists(id);
    try {
      return await this.prisma.dashboardSurveyForm.update({
        where: { id },
        data: {
          ...(dto.code !== undefined && { code: dto.code.trim() }),
          ...(dto.title !== undefined && { title: dto.title.trim() }),
          ...(dto.description !== undefined && {
            description: dto.description.trim(),
          }),
          ...(dto.isCdr !== undefined && { isCdr: dto.isCdr }),
          ...(dto.enabled !== undefined && { enabled: dto.enabled }),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Mã phiếu Dashboard đã tồn tại.');
      }
      throw error;
    }
  }

  async removeDashboardForm(id: number) {
    await this.ensureDashboardFormExists(id);
    return this.prisma.dashboardSurveyForm.delete({ where: { id } });
  }

  async findDashboardQuestions(dashboardFormId: number) {
    await this.ensureDashboardFormExists(dashboardFormId);
    const questions = await this.prisma.dashboardSurveyQuestion.findMany({
      where: { dashboardFormId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    return questions.map(({ options, ...question }) => ({
      ...question,
      options: JSON.parse(options) as string[],
    }));
  }

  async saveDashboardQuestions(
    dashboardFormId: number,
    dto: UpdateSurveyQuestionsDto,
  ) {
    await this.ensureDashboardFormExists(dashboardFormId);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.dashboardSurveyQuestion.deleteMany({
        where: { dashboardFormId },
      });
      if (dto.questions.length > 0) {
        await transaction.dashboardSurveyQuestion.createMany({
          data: dto.questions.map((question, index) => ({
            dashboardFormId,
            questionText: question.questionText.trim(),
            type: question.type,
            required: question.required,
            options: JSON.stringify(question.options),
            groupNo: question.groupNo,
            groupTitle: question.groupTitle?.trim() ?? '',
            sortOrder: question.sortOrder ?? index,
          })),
        });
      }
    });

    return this.findDashboardQuestions(dashboardFormId);
  }

  private async ensureDashboardFormExists(id: number) {
    const form = await this.prisma.dashboardSurveyForm.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!form) {
      throw new NotFoundException(
        `Không tìm thấy phiếu Dashboard có ID ${id}`,
      );
    }
  }

  async findQuestions(surveyFormId: number) {
    await this.ensureSurveyExists(surveyFormId);
    const questions = await this.prisma.surveyQuestion.findMany({
      where: { surveyFormId },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    return questions.map(({ options, ...question }) => ({
      ...question,
      options: JSON.parse(options) as string[],
    }));
  }

  async saveQuestions(
    surveyFormId: number,
    dto: UpdateSurveyQuestionsDto,
  ) {
    await this.ensureSurveyExists(surveyFormId);

    await this.prisma.$transaction(async (transaction) => {
      await transaction.surveyQuestion.deleteMany({ where: { surveyFormId } });
      if (dto.questions.length > 0) {
        await transaction.surveyQuestion.createMany({
          data: dto.questions.map((question, index) => ({
            surveyFormId,
            questionText: question.questionText.trim(),
            type: question.type,
            required: question.required,
            options: JSON.stringify(question.options),
            groupNo: question.groupNo,
            groupTitle: question.groupTitle?.trim() ?? '',
            sortOrder: question.sortOrder ?? index,
          })),
        });
      }
    });

    return this.findQuestions(surveyFormId);
  }

  private async ensureSurveyExists(id: number) {
    const survey = await this.prisma.surveyForm.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!survey) {
      throw new NotFoundException(`Không tìm thấy phiếu khảo sát có ID ${id}`);
    }
  }

  async create(dto: CreateSurveyFormDto) {
    try {
      return await this.prisma.surveyForm.create({
        data: {
          year: dto.year.trim(),
          code: dto.code.trim(),
          title: dto.title.trim(),
          description: dto.description?.trim() ?? '',
          isCdr: dto.isCdr ?? false,
          link: dto.link?.trim() ?? '',
          level: dto.level,
          enabled: dto.enabled ?? true,
          legacyLink: dto.legacyLink?.trim() ?? '',
          menu: dto.menu ?? 'main',
          classes: dto.classes?.trim() ?? '',
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Mã phiếu khảo sát đã tồn tại.');
      }
      throw error;
    }
  }

  async update(id: number, dto: UpdateSurveyFormDto) {
    const survey = await this.prisma.surveyForm.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!survey) {
      throw new NotFoundException(`Không tìm thấy phiếu khảo sát có ID ${id}`);
    }

    try {
      return await this.prisma.surveyForm.update({
        where: { id },
        data: {
          ...(dto.year !== undefined && { year: dto.year.trim() }),
          ...(dto.code !== undefined && { code: dto.code.trim() }),
          ...(dto.title !== undefined && { title: dto.title.trim() }),
          ...(dto.description !== undefined && {
            description: dto.description.trim(),
          }),
          ...(dto.isCdr !== undefined && { isCdr: dto.isCdr }),
          ...(dto.link !== undefined && { link: dto.link.trim() }),
          ...(dto.level !== undefined && { level: dto.level }),
          ...(dto.enabled !== undefined && { enabled: dto.enabled }),
          ...(dto.legacyLink !== undefined && {
            legacyLink: dto.legacyLink.trim(),
          }),
          ...(dto.menu !== undefined && { menu: dto.menu }),
          ...(dto.classes !== undefined && { classes: dto.classes.trim() }),
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Mã phiếu khảo sát đã tồn tại.');
      }
      throw error;
    }
  }

  async remove(id: number) {
    const survey = await this.prisma.surveyForm.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!survey) {
      throw new NotFoundException(`Không tìm thấy phiếu khảo sát có ID ${id}`);
    }

    return this.prisma.surveyForm.delete({ where: { id } });
  }

  private async resolveSurveyBySlug(slug: string) {
    const clean = decodeURIComponent(slug || '').trim();
    const numericId = Number(clean);
    if (Number.isInteger(numericId) && numericId > 0) {
      const byId = await this.prisma.surveyForm.findUnique({
        where: { id: numericId },
        include: { questions: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
      });
      if (byId) return byId;
    }

    const allForms = await this.prisma.surveyForm.findMany({
      include: { questions: { orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }] } },
      orderBy: { id: 'desc' },
    });

    const lower = clean.toLowerCase();
    const found = allForms.find((f) => {
      const linkTail = (f.link || '').replace(/\/+$/, '').split('/').pop()?.toLowerCase() || '';
      const codeLower = (f.code || '').toLowerCase();
      const classesLower = (f.classes || '').toLowerCase();
      return (
        linkTail === lower ||
        codeLower === lower ||
        classesLower === lower
      );
    });

    if (!found) {
      throw new NotFoundException(`Không tìm thấy phiếu khảo sát "${clean}".`);
    }
    return found;
  }

  async findPublicSurvey(slug: string) {
    const form = await this.resolveSurveyBySlug(slug);
    return {
      id: form.id,
      code: form.code,
      title: form.title,
      description: form.description,
      year: form.year,
      classes: form.classes,
      isCdr: form.isCdr,
      enabled: form.enabled,
      questions: form.questions.map((q) => ({
        id: q.id,
        questionText: q.questionText,
        type: q.type,
        required: q.required,
        options: (() => {
          try {
            const parsed = JSON.parse(q.options);
            return Array.isArray(parsed) ? parsed.map(String) : [];
          } catch {
            return [];
          }
        })(),
        groupNo: q.groupNo,
        groupTitle: q.groupTitle,
        sortOrder: q.sortOrder,
      })),
    };
  }

  async submitPublicSurvey(slug: string, answers: Record<string, unknown>) {
    const form = await this.resolveSurveyBySlug(slug);
    if (!form.enabled) {
      throw new ConflictException('Phiếu khảo sát này hiện đang tạm đóng.');
    }

    const created = await this.prisma.surveyResponse.create({
      data: {
        surveyFormId: form.id,
        answers: JSON.stringify(answers || {}),
      },
    });

    return {
      id: created.id,
      surveyFormId: form.id,
      submittedAt: created.submittedAt,
      message: 'Đã ghi nhận phản hồi khảo sát thành công.',
    };
  }
}
