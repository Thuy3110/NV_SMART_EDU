import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { AssessmentsService, CloScoreImportRow } from './assessments.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';

@Controller('assessments')
@UseGuards(JwtAuthGuard)
export class AssessmentsController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Post('import-clo-scores')
  importCloScores(@Body('rows') rows: CloScoreImportRow[]) {
    return this.assessmentsService.importCloScores(rows);
  }

  @Get('plo-results')
  getPloResults(
    @Query('majorId') majorId: string,
    @Query('cohortYear') cohortYear: string,
  ) {
    return this.assessmentsService.getPloResults(Number(majorId), Number(cohortYear));
  }

  @Get('clo-template')
  getCloTemplate(
    @Query('majorId') majorId: string,
    @Query('cohortYear') cohortYear: string,
  ) {
    return this.assessmentsService.getCloTemplate(Number(majorId), Number(cohortYear));
  }

  @Get('indirect-survey-results')
  getIndirectSurveyResults(@Query('majorId') majorId?: string) {
    return this.assessmentsService.getIndirectSurveyResults(
      majorId ? Number(majorId) : undefined,
    );
  }
}
