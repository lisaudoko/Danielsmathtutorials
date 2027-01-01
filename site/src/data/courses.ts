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
  /** "Unit 1", or "Extension". */
  label: string;
  title: string;
  lessons: LessonOutline[];
}

/** A unit's short name, from its lesson numbers: "1" to "9", or "e" for an extension. */
export const unitId = (unit: Unit) => unit.lessons[0].id.split('-')[0];

export interface Course {
  /** Its address under /lessons/, and its folder in private/lessons/. */
  slug: string;
  name: string;
  /** The grade in grades.ts it belongs to, matched with the grade chosen at sign-up. */
  grade: string;
  /** A few words on what it covers, for the course boxes. */
  about: string;
  units: Unit[];
  /** Has a graded worksheet for every unit. */
  worksheets?: boolean;
}

const unit = (number: number | 'e', title: string, lessons: [title: string, goal: string][]): Unit => ({
  label: number === 'e' ? 'Extension' : `Unit ${number}`,
  title,
  lessons: lessons.map(([name, goal], i) => ({ id: `${number}-${i + 1}`, title: name, goal })),
});

/** "1-1" is shown as 1.1, and "e-1" as E.1. */
export const lessonNumber = (id: string) => id.replace('-', '.').toUpperCase();

const grade3 = [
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
];

const calculus1 = [
  unit(1, 'Limits and Continuity', [
    ['Limits from graphs and tables', 'Read a limit from a table or a graph, find one-sided limits, and explain why a limit does or does not exist.'],
    ['Limit laws and algebra for 0/0 limits', 'Evaluate limits by direct substitution, and resolve 0/0 forms by factoring, using a conjugate, or combining fractions.'],
    ['Trig, exponential and log limits, and the Squeeze Theorem', 'Use the basic trig limits, apply the Squeeze Theorem, and evaluate limits that mix trig, exponential and log functions. All angles are in radians.'],
    ['Infinite limits and limits at infinity', 'Find vertical and horizontal asymptotes, evaluate limits at infinity of rational functions and roots, and interpret a limit at infinity as long-run behavior.'],
    ['Continuity', 'State the three-part definition of continuity, classify discontinuities, find where a function is continuous, and choose a constant that makes a piecewise function continuous.'],
    ['The Intermediate Value Theorem and bisection', 'State the IVT, use it to show an equation has a solution, check its hypotheses, and trap a root with the bisection method by hand.'],
  ]),
  unit(2, 'The Derivative', [
    ['Tangent lines and rates of change', 'Connect the slope of a secant line to average rate of change, and the slope of a tangent line to instantaneous rate of change, and write a tangent line equation.'],
    ['The derivative as a limit', 'Use the limit definition to find f′(x) for polynomials, reciprocals and square roots, and read the notation f′(x), dy/dx and d/dx.'],
    ['Differentiability and the graph of f′', 'Explain why differentiable implies continuous but not the reverse, spot corners, cusps and vertical tangents, and connect the sign of f′ to the shape of f.'],
    ['Basic differentiation rules', 'Differentiate polynomials, roots and reciprocals with the constant, power, constant multiple and sum rules, and use f′ to find tangent lines and horizontal tangents.'],
    ['Product and quotient rules', 'Differentiate products and quotients, decide when to simplify first, and simplify the result.'],
    ['Higher-order derivatives and motion', 'Find second and third derivatives, and use position, velocity and acceleration to describe motion.'],
  ]),
  unit(3, 'Differentiation Techniques', [
    ['Derivatives of sine and cosine', 'Differentiate sine and cosine, combine them with the sum, product and quotient rules, and find tangent lines and horizontal tangents.'],
    ['Other trigonometric derivatives', 'Find the derivatives of tangent, cotangent, secant and cosecant, and differentiate expressions that combine them.'],
    ['The chain rule', 'Recognize composite functions and differentiate them with the chain rule, alone and combined with the power, product and quotient rules.'],
    ['Implicit differentiation', 'Differentiate equations in x and y, solve for dy/dx, and find slopes and tangent lines on curves that are not graphs of functions.'],
    ['Exponential and logarithmic derivatives', 'Differentiate eˣ, aˣ, ln x and logₐ x, combine them with the chain rule, and differentiate ln|x|.'],
    ['Inverse trigonometric derivatives', 'Differentiate arcsin, arccos and arctan, combine them with the chain rule, and explain where the formulas come from.'],
    ['Logarithmic differentiation and inverse functions', 'Use logarithmic differentiation for variable exponents and long products, and use the formula for the derivative of an inverse function.'],
  ]),
  unit(4, 'Related Rates and Approximation', [
    ['Related rates: the method', 'Set up a related rates problem with a sketch, a relating equation and implicit differentiation with respect to time, and solve for the unknown rate.'],
    ['Related rates: cones, shadows and angles', 'Use similar triangles and trigonometry to reduce a related rates problem to one relating equation, then solve problems with cones, shadows and angles of elevation.'],
    ['Linear approximation and differentials', 'Use the tangent line L(x) = f(a) + f′(a)(x − a) to approximate function values, and use differentials dy = f′(x) dx to estimate changes.'],
    ['Error estimation and small angles', 'Use differentials to estimate propagated and relative error, and use the small-angle approximations sin θ ≈ θ, tan θ ≈ θ and cos θ ≈ 1.'],
    ['L\'Hôpital\'s rule: 0/0 and ∞/∞', 'Recognize the indeterminate forms 0/0 and ∞/∞, apply L\'Hôpital\'s rule (including repeated use), and know when it does not apply.'],
    ['Other indeterminate forms', 'Convert 0·∞ and ∞−∞ forms to quotients, and use logarithms for the forms 1^∞, 0⁰ and ∞⁰, so that L\'Hôpital\'s rule applies.'],
    ['Related rates workshop', 'Choose the right relating equation for a mixed set of related rates problems (a product, a right triangle with a fixed side, a cone of fixed shape, and an angle) and solve each with the four-step method.'],
  ]),
  unit(5, 'Shape of a Function', [
    ['Rolle\'s Theorem and the Mean Value Theorem', 'State Rolle\'s Theorem and the Mean Value Theorem, check their hypotheses, and find the number c that they guarantee.'],
    ['Critical points and absolute extrema', 'Find critical numbers and use the Closed Interval Method to find absolute maximum and minimum values of a continuous function on [a, b].'],
    ['Increasing, decreasing and the first derivative test', 'Use the sign of f′ to find intervals of increase and decrease, and classify critical numbers as local maxima, local minima or neither.'],
    ['Concavity and the second derivative test', 'Use f″ to find intervals of concavity and inflection points, and apply the Second Derivative Test to classify critical numbers.'],
    ['Asymptotes and end behavior', 'Find horizontal, vertical and slant asymptotes of a function, and describe its behavior as x → ±∞.'],
    ['Curve sketching', 'Combine domain, intercepts, symmetry, asymptotes, increasing and decreasing behavior, extrema and concavity to sketch a graph and describe it in words.'],
  ]),
  unit(6, 'Optimization', [
    ['The optimization method', 'Translate a word problem into an objective function and a constraint, reduce to one variable, and find and justify the maximum or minimum.'],
    ['Boxes and cans', 'Set up and solve optimization problems with volume and surface area, including boxes made from a sheet and cylindrical cans.'],
    ['Distance and inscribed shapes', 'Find the point on a curve closest to a given point, and the largest rectangle inscribed in a circle or under a curve, using the squared distance and the constraint.'],
    ['Cost, revenue and least-cost design', 'Maximize revenue and profit, minimize average cost, and choose the least-cost route using the derivative.'],
    ['Engineering and physics models', 'Optimize engineering models given as formulas, including power transfer, beam strength, projectile height and operating cost, and interpret the results with units.'],
    ['Justifying the optimum', 'Justify that a critical number gives an absolute maximum or minimum using the Closed Interval Method, the First Derivative Test or concavity, and recognize problems that have no optimum.'],
  ]),
  unit(7, 'Antiderivatives and the Definite Integral', [
    ['Antiderivatives and indefinite integrals', 'Find antiderivatives of powers, trigonometric and exponential functions, write the general antiderivative with the constant C, and solve a simple initial value problem.'],
    ['Sigma notation and area approximation', 'Use sigma notation, and approximate the area under a curve with left, right and midpoint sums, including from a table of data.'],
    ['Riemann sums and the exact area', 'Write a Riemann sum in sigma notation, use the formulas for the sums of 1, i and i², and take a limit as n grows to find an exact area.'],
    ['The definite integral', 'Define the definite integral as a limit of Riemann sums, evaluate simple integrals using geometry, interpret net signed area, and use the properties of integrals.'],
    ['The Fundamental Theorem of Calculus, Part 1', 'Differentiate an accumulation function g(x) = ∫ from a to x of f(t) dt using FTC Part 1, including limits that are functions of x, and use g′ to analyze g.'],
    ['The Fundamental Theorem of Calculus, Part 2', 'Evaluate definite integrals with F(b) − F(a), compute net and total area, and recognize when the theorem does not apply.'],
    ['Net change and average value', 'Use the integral of a rate of change to find net change, displacement and total distance, and find the average value of a function on an interval.'],
  ]),
  unit(8, 'Integration by Substitution', [
    ['The substitution method', 'Recognize the inner function and its derivative in an integrand, and use u-substitution to find indefinite integrals.'],
    ['Substitution in definite integrals', 'Evaluate definite integrals by substitution, changing the limits of integration to match the new variable.'],
    ['Exponential and logarithmic integrals', 'Integrate exponential functions with inner functions, and recognize integrals of the form ∫ f′(x)/f(x) dx as natural logarithms.'],
    ['Trigonometric integrals', 'Integrate trigonometric functions using substitution and the half-angle identity, including ∫ tan x dx and ∫ sin²x dx.'],
    ['Inverse trigonometric integrals', 'Recognize and integrate expressions that lead to arctan and arcsin, including forms with a constant a and with a completed square.'],
    ['Strategy and symmetry', 'Choose among the integration techniques of Units 7 and 8, handle substitutions where x must be rewritten in terms of u, and use even and odd symmetry to simplify definite integrals.'],
  ]),
  unit(9, 'Differential Equations', [
    ['Differential equations and their solutions', 'Recognize a differential equation, state its order, verify that a function is a solution, and use an initial condition to find a particular solution.'],
    ['Slope fields and Euler’s method', 'Compute slopes from y′ = f(x, y), read a slope field, and approximate a solution by hand with Euler’s method.'],
    ['Separable equations', 'Solve separable differential equations by separating the variables and integrating, and use an initial condition to find the particular solution.'],
    ['Exponential growth and decay', 'Model growth and decay with y′ = ky, find k from data, and use doubling time and half-life.'],
    ['Newton’s law of cooling and mixing', 'Model cooling, warming and mixing problems with y′ = k(y − A), and solve them by shifting to the difference from equilibrium.'],
    ['Logistic growth and equilibria', 'Find equilibrium solutions of y′ = f(y), decide their stability from the sign of f, and interpret the logistic equation.'],
  ]),
  unit('e', 'Applications of Integrals', [
    ['Area between two curves', 'Set up and evaluate the area between two curves as the integral of top minus bottom, finding the limits from the intersection points.'],
    ['Crossing curves and horizontal slices', 'Find areas when the curves cross by splitting the integral, and use horizontal slices (integrating in y) when they make the setup simpler.'],
    ['Volumes by slicing: disks', 'Find the volume of a solid of revolution by slicing it into thin disks and integrating πr².'],
    ['Washers: regions with a hole', 'Find volumes of solids of revolution with a hole using washers, including rotation about lines other than the coordinate axes.'],
    ['Cylindrical shells', 'Find volumes of solids of revolution by slicing parallel to the axis into thin cylindrical shells, V = 2π ∫ (radius) (height) dx.'],
    ['Choosing a method and known cross-sections', 'Choose among disks, washers and shells, compute volumes of solids with known cross-sections, and use volume formulas in applications.'],
  ]),
];

const calculus2 = [
  unit(1, 'Integration Foundations', [
    ['Riemann sums and area', 'Approximate the area under a curve with left, right and midpoint sums, from a formula or from a table, and decide whether a sum over- or underestimates.'],
    ['The definite integral and its properties', 'Define the definite integral as a limit of Riemann sums, interpret it as net signed area, evaluate simple integrals with geometry, and use the properties of integrals.'],
    ['The Fundamental Theorem of Calculus', 'Evaluate definite integrals with antiderivatives (Part 2) and differentiate an integral with a variable upper limit (Part 1), including the chain rule.'],
    ['Net change and motion', 'Use the integral of a rate to find net change, and use velocity to find displacement and total distance, splitting at sign changes.'],
    ['Substitution', 'Recognize when a substitution u = g(x) reverses the chain rule, carry it out, return to x, and check the answer by differentiating.'],
    ['Definite integrals, exponentials, logs and inverse trig', 'Use substitution in definite integrals by changing the limits, and integrate 1/x, eˣ, 1/(1 + x²) and 1/√(1 − x²).'],
  ]),
  unit(2, 'Applications of Integration', [
    ['Area between curves', 'Find the area between two curves by integrating top minus bottom (or right minus left), locating intersection points and splitting at crossings.'],
    ['Volume by slicing', 'Find the volume of a solid from its cross-sectional area A(x), including squares, semicircles and equilateral triangles built on a base region.'],
    ['Disks and washers', 'Find the volume of a solid of revolution using disks and washers, about the x-axis, the y-axis and other horizontal or vertical lines.'],
    ['Cylindrical shells', 'Find the volume of a solid of revolution with the shell method, V = 2π ∫ (radius)(height) dx, about the y-axis and other vertical lines.'],
    ['Work', 'Compute the work done by a variable force, a spring, a hanging cable and pumping liquid from a tank by slicing and integrating.'],
    ['Arc length and average value', 'Find the length of a curve with L = ∫√(1 + [f′(x)]²) dx and the average value of a function on an interval.'],
  ]),
  unit(3, 'Techniques of Integration', [
    ['Integration by parts', 'Use integration by parts, ∫u dv = uv − ∫v du, choosing u and dv with the LIATE guide.'],
    ['Repeated parts, definite integrals and arctan', 'Apply integration by parts repeatedly, evaluate definite integrals by parts, integrate inverse trig functions, and solve integrals that return to themselves.'],
    ['Trigonometric integrals', 'Integrate products and powers of sine, cosine, tangent and secant using identities and substitution.'],
    ['Trigonometric substitution', 'Evaluate integrals containing √(a² − x²), √(a² + x²) or √(x² − a²) by trigonometric substitution and a reference triangle.'],
    ['Partial fractions', 'Integrate rational functions by long division when needed and decomposition into partial fractions, including repeated and irreducible quadratic factors.'],
    ['Choosing a method', 'Choose among substitution, parts, trig identities, trig substitution, completing the square and partial fractions, and combine methods when needed.'],
  ]),
  unit(4, 'Improper and Numerical Integration', [
    ['Improper integrals: infinite intervals', 'Evaluate integrals over infinite intervals as limits and decide whether they converge or diverge.'],
    ['Improper integrals: discontinuous integrands', 'Evaluate integrals whose integrand is unbounded at an endpoint or interior point, using limits and splitting.'],
    ['Comparison tests for improper integrals', 'Decide whether an improper integral converges by comparing it with a simpler integral such as the p-integral.'],
    ['Trapezoid and midpoint rules', 'Approximate definite integrals with the trapezoid and midpoint rules, including from tables, and predict the direction of the error from concavity.'],
    ['Simpson\'s rule and error bounds', 'Apply Simpson\'s rule and use error bounds to choose the number of subintervals for a required accuracy.'],
  ]),
  unit(5, 'Sequences', [
    ['Sequences and formulas', 'List terms of a sequence from explicit and recursive formulas, and write formulas for arithmetic, geometric and other patterns.'],
    ['Limits of sequences', 'Decide whether a sequence converges and find its limit using limit laws, rational-function methods and conjugates.'],
    ['Squeeze theorem and special limits', 'Find limits of sequences using the squeeze theorem, L\'Hôpital\'s rule and the standard limits rⁿ, (1 + c/n)ⁿ and growth rates.'],
    ['Monotone and bounded sequences', 'Test whether a sequence is monotonic and bounded, and use the Monotone Convergence Theorem to prove convergence.'],
    ['Recursive sequences and their limits', 'Prove that a recursive sequence converges and find its limit by solving the fixed-point equation L = g(L).'],
  ]),
  unit(6, 'Infinite Series', [
    ['Series and geometric series', 'Define an infinite series through its partial sums, and sum a convergent geometric series.'],
    ['Telescoping series and the divergence test', 'Sum telescoping series, write repeating decimals as fractions, and use the divergence test.'],
    ['The integral test and p-series', 'Use the integral test and the p-series test to decide convergence of series with positive decreasing terms.'],
    ['Comparison and limit comparison tests', 'Decide convergence of positive series by direct comparison and limit comparison with p-series and geometric series.'],
    ['Alternating series and absolute convergence', 'Apply the alternating series test, bound the error, and classify series as absolutely or conditionally convergent.'],
    ['Ratio and root tests', 'Apply the ratio and root tests to series with factorials, exponentials and nth powers.'],
    ['Choosing a test for a series', 'Choose an efficient test for a given series and justify the conclusion, including absolute or conditional convergence.'],
  ]),
  unit(7, 'Power Series and Taylor Series', [
    ['Power series and radius of convergence', 'Find the radius of convergence of a power series with the ratio test.'],
    ['The interval of convergence', 'Test the endpoints and write the full interval of convergence.'],
    ['Power series for functions', 'Build power series for functions from the geometric series by substitution, differentiation and integration.'],
    ['Taylor and Maclaurin series', 'Build Taylor polynomials and Taylor series from derivatives at a point.'],
    ['Using known series', 'Build new series from the standard Maclaurin series and use them for limits and integrals.'],
    ['Taylor remainder and error bounds', 'Bound the error of a Taylor polynomial with Taylor\'s inequality and the alternating series estimate.'],
  ]),
  unit(8, 'Parametric Curves', [
    ['Parametric equations and eliminating the parameter', 'Sketch parametric curves, show their direction, and eliminate the parameter.'],
    ['Tangent lines and second derivatives', 'Find dy/dx and d²y/dx² for a parametric curve and locate horizontal and vertical tangents.'],
    ['Arc length of parametric curves', 'Set up and evaluate the arc length integral of a parametric curve.'],
    ['Area under a parametric curve', 'Compute areas under and inside parametric curves using A = ∫ y dx.'],
    ['Speed and surface area of revolution', 'Compute speed and distance traveled, and the surface area of a parametric curve revolved about an axis.'],
  ]),
  unit(9, 'Polar Curves', [
    ['Polar coordinates and conversion', 'Convert between polar and Cartesian coordinates and equations.'],
    ['Graphing polar curves', 'Recognize and sketch circles, cardioids, limaçons and roses.'],
    ['Tangent lines to polar curves', 'Find slopes and horizontal and vertical tangents of polar curves.'],
    ['Area in polar coordinates', 'Compute area enclosed by a polar curve using A = ½∫ r² dθ.'],
    ['Area between polar curves', 'Find intersection angles and the area between two polar curves.'],
    ['Arc length in polar coordinates', 'Compute the length of a polar curve.'],
  ]),
  unit('e', 'Differential Equations', [
    ['Differential equations and slope fields', 'Verify solutions of differential equations and read slope fields.'],
    ['Euler\'s method', 'Approximate solutions of y′ = f(x, y) with Euler\'s method.'],
    ['Separable equations', 'Solve separable differential equations with initial conditions.'],
    ['Growth, decay and logistic models', 'Model growth, decay and logistic change with differential equations.'],
    ['Mixing problems', 'Set up and solve tank mixing problems with a differential equation.'],
  ]),
];

export const courses: Course[] = [
  { slug: 'grade-3', name: 'Grade 3', grade: 'grade-3', about: 'Multiplication, division, fractions and shapes.', units: grade3, worksheets: true },
  { slug: 'calculus-1', name: 'Calculus 1', grade: 'college', about: 'Limits, derivatives and an introduction to integrals.', units: calculus1, worksheets: true },
  { slug: 'calculus-2', name: 'Calculus 2', grade: 'college', about: 'Integration, series and polar curves.', units: calculus2, worksheets: true },
];
