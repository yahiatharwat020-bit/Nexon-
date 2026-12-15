import { Assessment, Course, GradeBand, GradingScaleConfig, Semester } from '../types/nexus';

export interface CourseGradeSummary {
  course: Course;
  gradedWeight: number;
  totalConfiguredWeight: number;
  weightedPercentage: number | null;
  letterGrade: string;
  gradePoints: number | null;
  breakdown: {
    assessmentTitle: string;
    type: string;
    obtained: number;
    max: number;
    weight: number;
    contribution: number;
  }[];
}

export interface GpaCalculationResult {
  gpa: number | null;
  totalCredits: number;
  gradedCredits: number;
  totalQualityPoints: number;
  courseSummaries: CourseGradeSummary[];
  explanation: string[];
}

export function resolveGradeBand(percentage: number, scale: GradingScaleConfig): GradeBand {
  const sorted = [...scale.bands].sort((a, b) => b.minPercentage - a.minPercentage);
  for (const band of sorted) {
    if (percentage >= band.minPercentage) {
      return band;
    }
  }
  return sorted[sorted.length - 1] || { id: 'fallback', letter: 'F', minPercentage: 0, gradePoints: 0 };
}

export function calculateCourseGrade(
  course: Course,
  assessments: Assessment[],
  scale: GradingScaleConfig
): CourseGradeSummary {
  const courseAssessments = assessments.filter((a) => a.courseId === course.id);
  const totalConfiguredWeight = courseAssessments.reduce((sum, a) => sum + (a.weight || 0), 0);

  const graded = courseAssessments.filter(
    (a) => a.obtainedGrade !== null && a.obtainedGrade !== undefined && a.maxGrade > 0 && a.weight > 0
  );

  if (graded.length === 0) {
    return {
      course,
      gradedWeight: 0,
      totalConfiguredWeight,
      weightedPercentage: null,
      letterGrade: '—',
      gradePoints: null,
      breakdown: [],
    };
  }

  let gradedWeight = 0;
  let weightedSum = 0;
  const breakdown: CourseGradeSummary['breakdown'] = [];

  for (const item of graded) {
    const obtained = Number(item.obtainedGrade);
    const ratio = obtained / item.maxGrade;
    const contribution = ratio * item.weight;
    gradedWeight += item.weight;
    weightedSum += contribution;
    breakdown.push({
      assessmentTitle: item.title,
      type: item.type,
      obtained,
      max: item.maxGrade,
      weight: item.weight,
      contribution,
    });
  }

  // Normalize across graded weight so partial-semester grades reflect current standing accurately
  const weightedPercentage = gradedWeight > 0 ? (weightedSum / gradedWeight) * 100 : null;
  const band = weightedPercentage !== null ? resolveGradeBand(weightedPercentage, scale) : null;

  return {
    course,
    gradedWeight,
    totalConfiguredWeight,
    weightedPercentage,
    letterGrade: band ? band.letter : '—',
    gradePoints: band ? band.gradePoints : null,
    breakdown,
  };
}

export function calculateGpaForCourses(
  courses: Course[],
  assessments: Assessment[],
  scale: GradingScaleConfig
): GpaCalculationResult {
  const courseSummaries = courses.map((course) => calculateCourseGrade(course, assessments, scale));
  const totalCredits = courses.reduce((sum, c) => sum + (c.credits || 0), 0);

  let gradedCredits = 0;
  let totalQualityPoints = 0;
  const explanation: string[] = [];

  for (const summary of courseSummaries) {
    if (summary.gradePoints !== null && summary.course.credits > 0) {
      const qp = summary.gradePoints * summary.course.credits;
      gradedCredits += summary.course.credits;
      totalQualityPoints += qp;
      explanation.push(
        `${summary.course.code || summary.course.name}: ${summary.weightedPercentage?.toFixed(1)}% (${summary.letterGrade} = ${summary.gradePoints.toFixed(2)} pts) × ${summary.course.credits} cr = ${qp.toFixed(2)} quality pts`
      );
    }
  }

  const gpa = gradedCredits > 0 ? totalQualityPoints / gradedCredits : null;

  if (gpa !== null) {
    explanation.push(
      `Total: ${totalQualityPoints.toFixed(2)} quality pts ÷ ${gradedCredits} graded credit hours = ${gpa.toFixed(2)} GPA`
    );
  } else {
    explanation.push('Enter graded assessments on courses with credit hours to compute weighted GPA.');
  }

  return {
    gpa,
    totalCredits,
    gradedCredits,
    totalQualityPoints,
    courseSummaries,
    explanation,
  };
}

export function calculateSemesterGpa(
  semester: Semester,
  courses: Course[],
  assessments: Assessment[],
  scale: GradingScaleConfig
): GpaCalculationResult {
  const semCourses = courses.filter((c) => c.semesterId === semester.id);
  return calculateGpaForCourses(semCourses, assessments, scale);
}

export function calculateTargetGpaScenario(
  currentQualityPoints: number,
  completedCredits: number,
  upcomingCredits: number,
  desiredCumulativeGpa: number,
  maxGpa: number
): {
  requiredGpa: number | null;
  feasible: boolean;
  message: string;
} {
  if (upcomingCredits <= 0) {
    return {
      requiredGpa: null,
      feasible: false,
      message: 'Add upcoming credit hours (> 0) to project the required average.',
    };
  }
  const totalTargetPoints = desiredCumulativeGpa * (completedCredits + upcomingCredits);
  const neededPoints = totalTargetPoints - currentQualityPoints;
  const requiredGpa = neededPoints / upcomingCredits;

  if (requiredGpa <= 0) {
    return {
      requiredGpa: 0,
      feasible: true,
      message: `Your current standing already meets or exceeds ${desiredCumulativeGpa.toFixed(2)} across those credits.`,
    };
  }
  if (requiredGpa > maxGpa) {
    return {
      requiredGpa,
      feasible: false,
      message: `Requires ${requiredGpa.toFixed(2)} GPA over ${upcomingCredits} credits, which exceeds the ${maxGpa.toFixed(2)} scale maximum.`,
    };
  }
  return {
    requiredGpa,
    feasible: true,
    message: `You need an average of ${requiredGpa.toFixed(2)} GPA across your next ${upcomingCredits} credit hours.`,
  };
}

export interface GpaScenarioResult {
  projectedSemesterGpa: number | null;
  projectedCumulativeGpa: number | null;
  totalCredits: number;
  totalQualityPoints: number;
  courseBreakdown: {
    course: Course;
    percentage: number;
    letter: string;
    gradePoints: number;
    isSimulated: boolean;
  }[];
}

export function simulateProjectedGpa(
  courses: Course[],
  assessments: Assessment[],
  scale: GradingScaleConfig,
  hypotheticalPercentages: Record<string, number>,
  currentSemesterId?: string
): GpaScenarioResult {
  let cumCredits = 0;
  let cumQualityPoints = 0;
  let semCredits = 0;
  let semQualityPoints = 0;
  const courseBreakdown: GpaScenarioResult['courseBreakdown'] = [];

  for (const course of courses) {
    const actual = calculateCourseGrade(course, assessments, scale);
    const hasOverride = typeof hypotheticalPercentages[course.id] === 'number';
    const pct = hasOverride
      ? Math.max(0, Math.min(100, hypotheticalPercentages[course.id]))
      : actual.weightedPercentage;

    if (pct !== null && course.credits > 0) {
      const band = resolveGradeBand(pct, scale);
      const qp = band.gradePoints * course.credits;
      cumCredits += course.credits;
      cumQualityPoints += qp;
      if (currentSemesterId && course.semesterId === currentSemesterId) {
        semCredits += course.credits;
        semQualityPoints += qp;
      }
      courseBreakdown.push({
        course,
        percentage: pct,
        letter: band.letter,
        gradePoints: band.gradePoints,
        isSimulated: hasOverride,
      });
    }
  }

  return {
    projectedSemesterGpa: semCredits > 0 ? semQualityPoints / semCredits : null,
    projectedCumulativeGpa: cumCredits > 0 ? cumQualityPoints / cumCredits : null,
    totalCredits: cumCredits,
    totalQualityPoints: cumQualityPoints,
    courseBreakdown,
  };
}
