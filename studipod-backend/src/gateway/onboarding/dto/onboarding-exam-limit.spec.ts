import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ONBOARDING_RULES } from '../onboarding.constants';
import { CandidateExamAnswerDto } from './onboarding.dto';

const examsOf = (count: number) =>
  Array.from({ length: count }, (_, n) => ({ examId: `gb-exam-${n}`, month: null }));

async function problemsFor(count: number): Promise<string[]> {
  const body = plainToInstance(CandidateExamAnswerDto, { exams: examsOf(count) });
  const errors = await validate(body);
  return errors.flatMap((error) => Object.keys(error.constraints ?? {}));
}

describe('CandidateExamAnswerDto: one exam in onboarding', () => {
  it('accepts one exam', async () => {
    expect(ONBOARDING_RULES.maxExams).toBe(1);
    expect(await problemsFor(1)).toEqual([]);
  });

  it('refuses a second exam: more are added in My exams', async () => {
    expect(await problemsFor(2)).toContain('arrayMaxSize');
  });
});
