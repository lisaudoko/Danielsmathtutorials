export interface Grade {
  slug: string;
  short: string;
  name: string;
  topics: string[];
}

export const grades: Grade[] = [
  { slug: 'kindergarten', short: 'K', name: 'Kindergarten', topics: ['Counting 1-20', 'Shapes and Colors', 'Simple Addition (1-10)', 'Simple Subtraction (1-10)', 'Comparing Sizes', 'Patterns and Sorting'] },
  { slug: 'grade-1', short: '1', name: 'Grade 1', topics: ['Counting to 100', 'Addition and Subtraction (1-20)', 'Place Value (Tens and Ones)', 'Measurement Basics', 'Telling Time (Hour)', 'Money Recognition'] },
  { slug: 'grade-2', short: '2', name: 'Grade 2', topics: ['Addition and Subtraction (1-100)', 'Skip Counting', 'Introduction to Multiplication', 'Place Value (Hundreds)', 'Time to 5 Minutes', 'Measuring Length'] },
  { slug: 'grade-3', short: '3', name: 'Grade 3', topics: ['Multiplication Tables', 'Division Basics', 'Fractions (Halves, Thirds, Fourths)', 'Area and Perimeter', 'Rounding Numbers', 'Word Problems'] },
  { slug: 'grade-4', short: '4', name: 'Grade 4', topics: ['Multi-Digit Multiplication', 'Long Division', 'Equivalent Fractions', 'Decimals', 'Angles and Geometry', 'Data and Graphs'] },
  { slug: 'grade-5', short: '5', name: 'Grade 5', topics: ['Fraction Operations', 'Decimal Operations', 'Volume and 3D Shapes', 'Order of Operations', 'Converting Units', 'Coordinate Planes'] },
  { slug: 'grade-6', short: '6', name: 'Grade 6', topics: ['Ratios and Proportions', 'Percentages', 'Integers and Number Lines', 'Expressions and Equations', 'Area and Surface Area', 'Statistics and Probability'] },
  { slug: 'grade-7', short: '7', name: 'Grade 7', topics: ['Solving Equations', 'Inequalities', 'Scale Drawings', 'Circle Geometry', 'Probability Experiments', 'Proportional Relationships'] },
  { slug: 'grade-8', short: '8', name: 'Grade 8', topics: ['Linear Equations', 'Functions and Graphing', 'Pythagorean Theorem', 'Volume of Cylinders and Cones', 'Systems of Equations', 'Scientific Notation'] },
  { slug: 'grade-9', short: '9', name: 'Grade 9 (Algebra I)', topics: ['Linear Functions', 'Quadratic Equations', 'Polynomials', 'Factoring', 'Exponential Functions', 'Systems of Equations'] },
  { slug: 'grade-10', short: '10', name: 'Grade 10 (Geometry)', topics: ['Proofs and Logic', 'Triangles and Congruence', 'Similarity and Proportions', 'Right Triangle Trigonometry', 'Circles and Arcs', 'Area and Volume'] },
  { slug: 'grade-11', short: '11', name: 'Grade 11 (Algebra II)', topics: ['Complex Numbers', 'Polynomial Functions', 'Rational Functions', 'Logarithms', 'Sequences and Series', 'Conic Sections'] },
  { slug: 'grade-12', short: '12', name: 'Grade 12 (Pre-Calculus)', topics: ['Advanced Functions', 'Trigonometric Functions', 'Polar Coordinates', 'Vectors and Matrices', 'Limits and Continuity', 'Introduction to Calculus'] },
  // College lessons are listed as courses in courses.ts.
  { slug: 'college', short: 'College', name: 'College', topics: [] },
];

export const stages = [
  { name: 'Elementary school', columns: 3, grades: grades.slice(0, 6) },
  { name: 'Middle school', columns: 3, grades: grades.slice(6, 9) },
  { name: 'High school', columns: 4, grades: grades.slice(9, 13) },
  { name: 'Higher education', columns: 1, grades: grades.slice(13) },
];

export type CalculatorKind = 'basic' | 'scientific' | 'scientific-radians';

/** Lessons from middle school up have a calculator. College starts in radians, as calculus needs. */
export function calculatorFor(grade: string): CalculatorKind | undefined {
  const stage = stages.findIndex((item) => item.grades.some(({ slug }) => slug === grade));
  return ([undefined, 'basic', 'scientific', 'scientific-radians'] as const)[stage];
}
