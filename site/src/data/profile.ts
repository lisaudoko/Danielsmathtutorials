// The choices offered during sign-up. Only `age` and `grade` are required.
// Ask for something only if the site will use it to personalize learning.
export const ages = [
  ...Array.from({ length: 15 }, (_, i) => ({ value: i + 4, label: String(i + 4) })),
  { value: 19, label: '19 to 24' },
  { value: 25, label: '25 or older' },
];

export const courses = [
  'Elementary math', 'Middle school math', 'Pre-Algebra', 'Algebra I', 'Geometry', 'Algebra II',
  'Trigonometry', 'Pre-Calculus', 'Calculus 1', 'Calculus 2', 'Statistics', 'Linear Algebra', 'Another course',
];

export const goals = ['Catch up', 'Keep up with class', 'Get ahead', 'Prepare for a test'];
export const confidence = ['I find it hard', 'I get by', 'I feel confident'];
export const styles = ['Videos', 'Practice questions', 'Printable worksheets', 'One-on-one tutoring'];
export const weeklyTime = ['Under 1 hour', '1 to 3 hours', 'More than 3 hours'];
