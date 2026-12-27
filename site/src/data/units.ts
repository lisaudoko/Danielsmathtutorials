// Public outline of each course: titles and goals only. Lesson content is
// members-only and lives outside the website. See "Members-only lessons" in
// docs/features.md. List a lesson here only when its content is ready.
export interface LessonOutline {
  /** Unit and lesson number, such as "1-1". */
  id: string;
  title: string;
  goal: string;
}

export interface Unit {
  title: string;
  lessons: LessonOutline[];
}

const unit = (number: number, title: string, lessons: [title: string, goal: string][]): Unit => ({
  title,
  lessons: lessons.map(([name, goal], i) => ({ id: `${number}-${i + 1}`, title: name, goal })),
});

export const units: Record<string, Unit[]> = {
  'grade-3': [
    unit(1, 'Place Value, Rounding, and Adding and Subtracting to 1,000', [
      ['Place value and comparing numbers', 'Read place value in numbers up to 9,999, then compare and order them.'],
      ['Rounding to the nearest ten', 'Round two-digit numbers to the nearest ten.'],
      ['Rounding to the nearest hundred', 'Round three-digit numbers to the nearest hundred.'],
      ['Adding within 1,000', 'Add two- and three-digit numbers, and regroup when you need to.'],
      ['Subtracting within 1,000', 'Subtract two- and three-digit numbers from three-digit numbers, and regroup when you need to.'],
    ]),
    unit(2, 'What Multiplication and Division Mean', [
      ['Equal groups and multiplication', 'Say what a multiplication equation means, and write one for equal groups.'],
      ['Arrays and multiplication', 'Use arrays, repeated addition and skip counting to find products.'],
      ['Sharing equally: division', 'Say what a division equation means, and divide to share or to make equal groups.'],
      ['Word problems: multiply or divide', 'Solve word problems with equal groups, arrays and measurement by multiplying or dividing.'],
      ['Finding the unknown number', 'Find the missing number in a multiplication or division equation.'],
    ]),
    unit(3, 'Multiplication and Division Facts, Properties, and Tens', [
      ['Switching the order of factors', 'Use the order property: switching the factors does not change the product.'],
      ['Grouping three factors', 'Use the grouping property: multiply three factors in any grouping to find the same product.'],
      ['Division as a missing factor', 'Solve a division by thinking of a multiplication with a missing factor.'],
      ['Strategies for multiplication facts', 'Use doubling, counting, tens and the nines trick to find facts, and divide with them.'],
      ['Multiplying by multiples of 10', 'Multiply a one-digit number by a multiple of 10 (10 to 90) using tens.'],
    ]),
    unit(4, 'Word Problems, Number Sentences, and Patterns', [
      ['Solving two-step word problems', 'Solve two-step word problems using addition, subtraction, multiplication and division.'],
      ['Writing equations with an unknown', 'Write equations with a letter for the unknown number to match a two-step word problem.'],
      ['Deciding if an answer is reasonable', 'Round numbers to estimate and decide whether an answer is reasonable.'],
      ['Order of operations', 'Use the order of operations: multiply and divide first, then add and subtract, left to right.'],
      ['Arithmetic patterns', 'Find and explain patterns in numbers, including patterns in the multiplication table.'],
      ['Missing symbols and number stories', 'Find the missing symbol that makes a number sentence true, and match stories to number sentences.'],
    ]),
    unit(5, 'Fractions as Numbers', [
      ['Equal parts and unit fractions', 'Name equal parts of a whole and read a unit fraction such as 1/4.'],
      ['Fractions of a whole and a set', 'Name fractions with more than one part, for a whole and for a set.'],
      ['Fractions on a number line', 'Show a fraction on a number line from 0 to 1 by counting equal jumps.'],
      ['Equivalent fractions', 'Show that two different fractions can name the same amount, such as 1/2 = 2/4.'],
      ['Whole numbers as fractions', 'Write whole numbers as fractions and find fractions that equal whole numbers.'],
      ['Comparing fractions', 'Compare two fractions with the same denominator using >, < or =.'],
    ]),
    unit(6, 'Time, Money, Length, Mass and Capacity', [
      ['Telling time to the minute', 'Tell and write the time on an analog clock to the nearest minute.'],
      ['Elapsed time', 'Find how much time has passed, up to 60 minutes, by jumping on a number line.'],
      ['Liquid volume and mass', 'Measure and estimate liquid volume and mass, and solve one-step word problems.'],
      ['Measuring length with a ruler', 'Use a ruler to measure length to the nearest quarter inch or centimeter.'],
      ['Comparing coins and bills', 'Find the total value of coins and bills and compare totals less than $5.00.'],
      ['Making change and rounding money', 'Make change from $5.00 or less and round money to the nearest dollar.'],
    ]),
    unit(7, 'Data: Picture Graphs, Bar Graphs and Line Plots', [
      ['Tally charts and tables', 'Read and make tally charts and tables, and count tally marks by 5s.'],
      ['Picture graphs with a key', 'Read and complete picture graphs with a key, including half symbols.'],
      ['Bar graphs with a scale', 'Read bar graphs with a scale, read bars between two lines, and draw bars.'],
      ['Solving problems with graphs', 'Solve one-step and two-step problems using picture graphs and bar graphs.'],
      ['Changing one display to another', 'Change data between tally charts, tables, picture graphs and bar graphs.'],
      ['Measuring and line plots', 'Measure to halves and fourths of an inch and show the data on a line plot.'],
    ]),
    unit(8, 'Shapes, Area and Perimeter', [
      ['Shapes and their attributes', 'Name polygons by their sides and corners, and tell what attributes different shapes share.'],
      ['Quadrilaterals', 'Recognize rectangles, rhombi and squares as quadrilaterals, and draw quadrilaterals that are none of these.'],
      ['Equal parts and unit fractions', 'Cut shapes into equal parts and name each part as a unit fraction of the whole.'],
      ['Area by counting unit squares', 'Find the area of a shape by counting unit squares, and name the answer in square units.'],
      ['Area of rectangles', 'Multiply side lengths to find the area of a rectangle, and split a shape into rectangles to find its area.'],
      ['Perimeter', 'Find perimeter by adding side lengths, find an unknown side, and compare rectangles with the same perimeter.'],
    ]),
  ],
};
