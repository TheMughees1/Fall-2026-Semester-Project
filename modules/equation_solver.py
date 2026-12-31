"""Step-by-step algebra and calculus with exact arithmetic and explicit checks.

Only numeric literals, a small set of functions and single-letter variables are
accepted. User input never goes to Python eval, exec, sympify or parse_expr.
"""

import ast
import json
import re
import sys

if __name__ == "__main__" and sys.platform == "linux":
    import resource

    resource.setrlimit(resource.RLIMIT_AS, (1100 * 1024**2, 1100 * 1024**2))
import sympy as s

from .common import InputError, require

L = s.latex
FUNCTIONS = {
    k: getattr(s, k)
    for k in (
        "sin",
        "cos",
        "tan",
        "sec",
        "csc",
        "cot",
        "atan",
        "acos",
        "asin",
        "sinh",
        "cosh",
        "tanh",
        "exp",
        "sqrt",
        "log",
    )
}
FUNCTIONS.update(ln=s.log, abs=s.Abs)
CONSTANTS = {"e": s.E, "pi": s.pi, "oo": s.oo, "inf": s.oo, "i": s.I}
TOKEN = re.compile(r"\d+(?:\.\d*)?|\.\d+|[a-zA-Z]+|\*\*|[-/+*^(),]")


def parse(raw, restrictions):
    raw = (
        raw.replace("−", "-")
        .replace("×", "*")
        .replace("÷", "/")
        .replace("π", "pi")
        .replace("²", "^2")
        .replace("³", "^3")
        .strip()
    )
    parts = TOKEN.findall(raw)
    require(
        raw and "".join(parts) == re.sub(r"\s+", "", raw) and len(parts) <= 120,
        "Use numbers, letters, parentheses and standard operators.",
    )
    tokens = []
    for t in parts:
        if t.isalpha() and len(t) > 1 and t not in FUNCTIONS and t not in CONSTANTS:
            require(
                len(t) <= 3, "Unknown function. Try sin(x), sqrt(x), exp(x) or log(x)."
            )
            tokens.extend(t)
        else:
            tokens.append(t)
    code = ""
    prev = ""
    for t in tokens:
        if (
            prev
            and (prev == ")" or prev[0].isalnum() or prev.startswith("."))
            and (t == "(" or t[0].isalnum() or t.startswith("."))
        ):
            if prev not in FUNCTIONS or t != "(":
                code += "*"
        if t[0].isdigit() or t.startswith("."):
            require(len(t) <= 14, "Use shorter numbers.")
        code += "**" if t == "^" else t
        prev = t
    tree = ast.parse(code, mode="eval")
    require(
        len(list(ast.walk(tree))) <= 180, "Break this expression into smaller parts."
    )

    def walk(n, depth=0):
        require(depth <= 24, "Too many nested operations.")
        visit = lambda a: walk(a, depth + 1)
        if isinstance(n, ast.Constant) and type(n.value) in (int, float):
            return s.Rational(ast.get_source_segment(code, n))
        if isinstance(n, ast.Name):
            if n.id in CONSTANTS:
                return CONSTANTS[n.id]
            require(len(n.id) == 1 and n.id.isalpha(), "Use one letter per variable.")
            return s.Symbol(n.id)
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.UAdd, ast.USub)):
            a = visit(n.operand)
            return a if isinstance(n.op, ast.UAdd) else -a
        if isinstance(n, ast.BinOp):
            a, b = visit(n.left), visit(n.right)
            if isinstance(n.op, ast.Add):
                return a + b
            if isinstance(n.op, ast.Sub):
                return a - b
            if isinstance(n.op, ast.Mult):
                return a * b
            if isinstance(n.op, ast.Div):
                require(b != 0, "Division by zero is undefined.")
                if b.free_symbols:
                    restrictions.append(b)
                return a / b
            if isinstance(n.op, ast.Pow):
                if b.is_number:
                    require(
                        b.is_Rational and abs(b) <= 100 and b.q <= 100,
                        "Use a rational exponent of magnitude at most 100.",
                    )
                require(
                    not isinstance(a, s.Pow) or not b.is_number or abs(b) <= 5,
                    "Simplify nested powers first.",
                )
                if b.is_negative and a.free_symbols:
                    restrictions.append(a)
                if a.is_Integer and b.is_Integer:
                    require(
                        int(a).bit_length() * abs(b) < 4000,
                        "The requested integer is too large.",
                    )
                return a**b
        if (
            isinstance(n, ast.Call)
            and isinstance(n.func, ast.Name)
            and n.func.id in FUNCTIONS
        ):
            require(
                len(n.args) == 1 or (n.func.id == "log" and len(n.args) == 2),
                "Check the function arguments.",
            )
            return FUNCTIONS[n.func.id](*[visit(q) for q in n.args])
        raise InputError("Only standard mathematical notation is accepted.")

    v = walk(tree.body)
    require(not v.has(s.zoo, s.nan), "The expression is undefined.")
    return v


def parse_eq(line, restrictions):
    parts = line.split("=")
    require(len(parts) <= 2, "Write one equality on each line.")
    return parse(parts[0], restrictions), parse(parts[1], restrictions) if len(
        parts
    ) > 1 else s.Integer(0)


def zero(value):
    v = s.simplify(value)
    if v == 0 or v.is_zero:
        return True
    if v.is_number and v.is_finite:
        try:
            return abs(complex(v.evalf())) < 1e-9
        except (ValueError, TypeError, OverflowError):
            pass
    return False


class Lesson:
    def __init__(self, options):
        self.mode = options.get("mode", "solve")
        self.domain = s.S.Complexes if options.get("domain") == "complex" else s.S.Reals
        self.steps = []
        self.restrictions = []
        self.lines = [
            t.strip()
            for t in re.split(r"[;\n]+", str(options.get("expr", "")))
            if t.strip()
        ]
        names = str(options.get("variable", "x")).replace(" ", "").split(",")
        require(
            0 < len(self.lines) <= 5 and sum(map(len, self.lines)) <= 450,
            "Write one expression or at most five equations.",
        )
        require(
            1 <= len(names) <= 5
            and len(set(names)) == len(names)
            and all(re.fullmatch("[a-zA-Z]", v) and v not in CONSTANTS for v in names),
            "Use one letter per variable, e.g. x or x,y. The letters e and i are constants.",
        )
        self.vars = list(map(s.Symbol, names))
        self.x = self.vars[0]
        self.options = options

    def add(self, label, math=""):
        require(len(math) <= 7500, "The exact form is long. Try solving numerically.")
        self.steps.append({"label": label, "math": math})

    def finish(self, math, note=""):
        require(len(math) < 9000, "The result is too long. Try a smaller input.")
        return {"steps": self.steps, "answer": math, "note": note}

    def value(self, key, default=""):
        t = str(self.options.get(key, default)).strip()
        v = parse(t, [])
        require(not v.free_symbols, "Use a numeric value, pi or inf for this option.")
        return v

    def run(self):
        x = self.x
        if self.mode == "ode":
            return self.ode()
        if self.mode == "system" or len(self.lines) > 1:
            return self.system()
        if self.mode in ("derivative", "integral", "limit", "factor", "simplify"):
            return self.calculus(parse(self.lines[0], self.restrictions))
        a, b = parse_eq(self.lines[0], self.restrictions)
        self.add("Start with the original equation.", L(a) + " = " + L(b))
        diff = a - b
        top, bottom = s.fraction(s.together(diff))
        blocked = s.S.EmptySet
        for d in set(self.restrictions + [bottom]):
            if x in d.free_symbols:
                self.add(
                    "Exclude values that make this denominator zero.", L(d) + r"\ne 0"
                )
                blocked = blocked.union(s.solveset(d, x, domain=self.domain))
        if bottom != 1:
            self.add(
                "Move all terms to the left and clear the denominator.", L(top) + "=0"
            )
        if not diff.free_symbols or x not in diff.free_symbols:
            if zero(diff):
                return self.finish(
                    L(x) + r"\in " + L(self.domain - blocked),
                    "The equality holds throughout its allowed domain.",
                )
            require(
                not diff.free_symbols, "Choose a variable that appears in the equation."
            )
            return self.finish(
                r"\varnothing", "Both sides are constants with different values."
            )
        if self.mode == "numeric":
            guess = self.value("point", "1")
            self.add(
                "Use Newton’s method from the initial guess.", L(x) + "_0=" + L(guess)
            )
            slope = s.diff(diff, x)
            self.add("Differentiate the residual.", "f'(" + L(x) + ")=" + L(slope))
            self.add(
                "Update the guess by subtracting the residual divided by its derivative.",
                r"x_{n+1}=x_n-\frac{f(x_n)}{f^\prime(x_n)}",
            )
            f = s.lambdify(x, diff, "mpmath")
            df = s.lambdify(x, slope, "mpmath")
            import mpmath as mp

            z = mp.mpf(str(s.N(guess, 16)))
            for k in range(24):
                if abs(f(z)) < 1e-12:
                    break
                require(
                    abs(df(z)) > 1e-15,
                    "Zero derivative. Try a different starting point.",
                )
                z = z - f(z) / df(z)
                if k < 7:
                    self.add(
                        "Iteration " + str(k + 1),
                        L(x) + "_{" + str(k + 1) + r"}\approx " + str(mp.nstr(z, 12)),
                    )
            require(
                abs(f(z)) < 1e-9 and abs(mp.im(z)) < 1e-10,
                "No real convergence. Try a different starting point.",
            )
            r = s.Float(float(mp.re(z)), 14)
            require(
                not any(zero(d.subs(x, r)) for d in self.restrictions)
                and zero(diff.subs(x, r)),
                "This estimate failed the original equation check.",
            )
            self.add("Substitution gives this residual.", L(s.N(diff.subs(x, r), 6)))
            return self.finish(
                L(x) + r"\approx " + L(r),
                "Verified one approximate real root near the starting point.",
            )
        if top.is_polynomial(x):
            poly = s.Poly(top, x)
            require(
                poly.degree() <= 20, "Use a lower degree or the numerical root mode."
            )
            self.add("Collect like terms.", L(poly.as_expr()) + "=0")
            if poly.degree() == 1:
                m, c = poly.all_coeffs()
                self.add(
                    "Move the constant term to the other side.", L(m * x) + "=" + L(-c)
                )
                self.add(
                    "Divide by the coefficient of the unknown.",
                    L(x)
                    + r"=\frac{"
                    + L(-c)
                    + "}{"
                    + L(m)
                    + "}="
                    + L(s.cancel(-c / m)),
                )
                if m.free_symbols:
                    self.add(
                        "This step assumes a nonzero coefficient.", L(m) + r"\ne 0"
                    )
            elif poly.degree() == 2:
                m, c, d = poly.all_coeffs()
                delta = s.simplify(c * c - 4 * m * d)
                self.add(
                    "Identify the quadratic coefficients.",
                    r"a=" + L(m) + r",\quad b=" + L(c) + r",\quad c=" + L(d),
                )
                self.add("Compute the discriminant.", r"\Delta=b^2-4ac=" + L(delta))
                self.add(
                    "Substitute into the quadratic formula.",
                    L(x)
                    + r"=\frac{-b\pm\sqrt{\Delta}}{2a}=\frac{"
                    + L(-c)
                    + r"\pm\sqrt{"
                    + L(delta)
                    + "}}{"
                    + L(2 * m)
                    + "}",
                )
                if delta.is_negative and self.domain == s.S.Reals:
                    self.add("A negative discriminant rules out real roots.")
            if poly.degree() >= 2:
                fact = s.factor(top)
                if fact != poly.as_expr():
                    self.add(
                        "Factor the polynomial and set each factor to zero.",
                        L(fact) + "=0",
                    )
                    for fac, power in s.factor_list(top, x)[1][:8]:
                        if s.degree(fac, x) == 1:
                            self.add(
                                "Solve a linear factor.",
                                L(fac)
                                + r"=0 \ \Rightarrow\ "
                                + L(x)
                                + "="
                                + L(s.solve(fac, x)[0]),
                            )
                elif poly.degree() > 2:
                    self.add(
                        "Find the roots of the remaining polynomial in the selected domain.",
                        L(poly.as_expr()) + "=0",
                    )
        else:
            self.add("Move every term to the left.", L(diff) + "=0")
            if diff.has(s.log):
                self.add(
                    "For real logarithms keep positive arguments. Exponentiate an isolated logarithm.",
                    r"\ln(u)=v\Rightarrow u=e^v",
                )
            if diff.has(s.exp) or any(
                x in p.exp.free_symbols for p in diff.atoms(s.Pow)
            ):
                self.add(
                    "For a positive real base use a logarithm to isolate the exponent.",
                    r"a^u=b\Rightarrow u=\frac{\ln b}{\ln a}",
                )
            if diff.has(s.sin, s.cos, s.tan):
                self.add(
                    "Include periodic solutions. Angles are in radians.",
                    r"k\in\mathbb{Z}",
                )
            if any(p.exp == s.Rational(1, 2) for p in diff.atoms(s.Pow)):
                self.add(
                    "Isolate the square root, square both sides, then check for extraneous roots.",
                    r"\sqrt{u}=v\Rightarrow u=v^2,\quad v\ge 0",
                )
            # Invert isolated functions explicitly when their algebra permits it.
            for left, right in ((a, b), (b, a)):
                if x in right.free_symbols or x not in left.free_symbols:
                    continue
                if left.func == s.log:
                    self.add(
                        "Undo the natural logarithm by taking e to both powers.",
                        L(left.args[0]) + "=" + L(s.exp(right)),
                    )
                elif left.func == s.exp and (
                    right.is_positive or self.domain == s.S.Complexes
                ):
                    self.add(
                        "Take a logarithm to obtain the principal branch.",
                        L(left.args[0]) + "=" + L(s.log(right)),
                    )
                elif (
                    left.is_Pow
                    and left.base.is_positive
                    and right.is_positive
                    and left.base != 1
                    and x in left.exp.free_symbols
                ):
                    self.add(
                        "Take logs on both sides.",
                        L(left.exp)
                        + r"\cdot "
                        + L(s.log(left.base))
                        + "="
                        + L(s.log(right)),
                    )
                    self.add(
                        "Divide by the logarithm of the base.",
                        L(left.exp)
                        + r"=\frac{"
                        + L(s.log(right))
                        + "}{"
                        + L(s.log(left.base))
                        + "}="
                        + L(s.simplify(s.log(right) / s.log(left.base))),
                    )
                elif left.func in (s.sin, s.cos, s.tan) and self.domain == s.S.Reals:
                    angle = {s.sin: s.asin, s.cos: s.acos, s.tan: s.atan}[left.func](
                        right
                    )
                    if angle.is_real:
                        self.add(
                            "Find the principal inverse-trigonometric angle.",
                            r"\theta=" + L(angle),
                        )
                        solutions = {
                            s.sin: r"\theta+2k\pi\quad\text{or}\quad \pi-\theta+2k\pi",
                            s.cos: r"\pm\theta+2k\pi",
                            s.tan: r"\theta+k\pi",
                        }
                        self.add(
                            "Recover the periodic branches.",
                            L(left.args[0]) + "=" + solutions[left.func],
                        )
            radicals = [
                u
                for u in diff.atoms(s.Pow)
                if u.exp == s.Rational(1, 2) and x in u.free_symbols
            ]
            if len(radicals) == 1 and self.domain == s.S.Reals:
                radical = radicals[0]
                coeff = diff.coeff(radical)
                if coeff != 0:
                    other = s.simplify(-(diff - coeff * radical) / coeff)
                    if not other.has(radical):
                        self.add(
                            "Isolate the radical. Its right side must be nonnegative.",
                            L(radical)
                            + "="
                            + L(other)
                            + r",\quad "
                            + L(other)
                            + r"\ge 0",
                        )
                        self.add(
                            "Square the two sides and factor the difference.",
                            L(s.factor(radical.base - other**2)) + "=0",
                        )
                        candidates = s.solveset(
                            radical.base - other**2, x, domain=s.S.Reals
                        )
                        if isinstance(candidates, s.FiniteSet):
                            self.add(
                                "Test each candidate in the original equation.",
                                L(x) + r"\in " + L(candidates),
                            )
                            for r in candidates:
                                if not zero(diff.subs(x, r)):
                                    self.add(
                                        "Discard this extraneous candidate.",
                                        L(x)
                                        + "="
                                        + L(r)
                                        + r"\Rightarrow "
                                        + L(a.subs(x, r))
                                        + r"\ne "
                                        + L(b.subs(x, r)),
                                    )

        roots = s.solveset(diff, x, domain=self.domain) - blocked
        require(
            not roots.has(s.ConditionSet),
            "No closed form was found. Try Numerical root and set a starting point.",
        )
        if roots == s.S.EmptySet:
            return self.finish(r"\varnothing", "No solution in the selected domain.")
        if isinstance(roots, s.FiniteSet):
            accepted = []
            verified = True
            for candidate in roots:
                left = a.subs(x, candidate)
                right = b.subs(x, candidate)
                if any(zero(r.subs(x, candidate)) for r in self.restrictions) or (
                    left - right
                ).has(s.nan, s.zoo):
                    continue
                check = zero(left - right)
                if (
                    not check
                    and (left - right).is_number
                    and (left - right).is_zero == False
                ):
                    continue
                accepted.append(candidate)
                verified = verified and check
                if len(accepted) <= 6:
                    self.add(
                        "Verify in the original equation."
                        if check
                        else "Check the remaining symbolic condition.",
                        L(x)
                        + "="
                        + L(candidate)
                        + r"\quad\Rightarrow\quad "
                        + L(left)
                        + (" = " if check else r"\stackrel{?}{=} ")
                        + L(right),
                    )
            roots = s.FiniteSet(*accepted)
            if not roots:
                return self.finish(r"\varnothing", "No valid roots after substitution.")
            ans = L(x) + (
                " = " + L(accepted[0]) if len(accepted) == 1 else r"\in " + L(roots)
            )
            return self.finish(
                ans,
                "Checked by substitution."
                if verified
                else "Review the symbolic conditions.",
            )
        return self.finish(
            L(x) + r"\in " + L(roots),
            "Solution set in the selected domain. Integer parameters describe repeated solutions.",
        )

    def system(self):
        equations = [parse_eq(line, self.restrictions) for line in self.lines]
        var = self.vars
        unknowns = set().union(*[(a - b).free_symbols for a, b in equations])
        if len(var) == 1 and len(unknowns) > 1:
            var = sorted(unknowns, key=str)
        require(
            1 < len(var) <= 5 and unknowns <= set(var),
            "Give all unknowns separated by commas.",
        )
        self.add(
            "Write the equations as a system.",
            r"\begin{cases}"
            + r"\\".join(L(a) + "=" + L(b) for a, b in equations)
            + r"\end{cases}",
        )
        expr = [a - b for a, b in equations]
        if all(
            t.is_polynomial(*var) and s.Poly(t, *var).total_degree() <= 1 for t in expr
        ):
            A, B = s.linear_eq_to_matrix(expr, var)
            matrix = A.row_join(B)
            self.add(
                "Build the augmented matrix in this order. " + ", ".join(map(str, var)),
                L(matrix),
            )
            row = 0
            for col in range(len(var)):
                pivot = next(
                    (r for r in range(row, matrix.rows) if matrix[r, col] != 0), None
                )
                if pivot is None:
                    continue
                if pivot != row:
                    matrix.row_swap(pivot, row)
                    self.add(f"Exchange rows {row + 1} and {pivot + 1}.", L(matrix))
                a = matrix[row, col]
                if a != 1:
                    matrix.row_op(row, lambda v, j: v / a)
                    self.add(f"Scale row {row + 1} to give a pivot of 1.", L(matrix))
                for i in range(matrix.rows):
                    k = matrix[i, col]
                    if i != row and k != 0:
                        matrix.row_op(i, lambda v, j: v - k * matrix[row, j])
                        self.add(
                            f"Eliminate column {col + 1} from row {i + 1}.", L(matrix)
                        )
                row += 1
            values = s.linsolve((A, B), var)
        else:
            require(len(var) <= 3, "Use at most three variables for nonlinear systems.")
            for eq in expr:
                self.add(
                    "Move the terms to one side and factor.", L(s.factor(eq)) + "=0"
                )
            values = s.nonlinsolve(expr, var)
        require(isinstance(values, s.FiniteSet) or not values, "Try a simpler system.")
        ok = []
        for v in values:
            mapping = dict(zip(var, v))
            if self.domain == s.S.Reals and any(a.is_real is False for a in v):
                continue
            if any(zero(r.subs(mapping)) for r in self.restrictions):
                continue
            residual = [s.simplify(t.subs(mapping)) for t in expr]
            require(
                all(zero(t) for t in residual),
                "Could not verify this system symbolically.",
            )
            self.add(
                "Verify that every residual is zero.",
                L(s.Tuple(*v)) + r"\Rightarrow " + L(s.Tuple(*residual)),
            )
            ok.append(v)
        return self.finish(
            L(s.Tuple(*var)) + r"\in " + L(s.FiniteSet(*ok)) if ok else r"\varnothing",
            "Free variables represent a family of solutions."
            if ok
            else "No solution in the chosen domain.",
        )

    def calculus(self, f):
        x = self.x
        self.add("Start with this expression.", L(f))
        for d in self.restrictions:
            self.add(
                "Keep this restriction from the original expression.", L(d) + r"\ne0"
            )
        if self.mode == "factor":
            self.add("Expand and collect like terms.", L(s.collect(s.expand(f), x)))
            ans = s.factor(f)
            self.add("Multiply back to verify.", L(s.expand(ans)))
            return self.finish(L(ans))
        if self.mode == "simplify":
            self.add("Use a common denominator.", L(s.together(f)))
            self.add("Cancel common factors.", L(s.cancel(f)))
            return self.finish(L(s.simplify(f)))
        if self.mode == "limit":
            a = self.value("point", "0")
            sign = self.options.get("side", "+-")
            require(sign in ("+-", "+", "-"), "Choose a side.")
            if a in (s.oo, -s.oo):
                sign = "-" if a == s.oo else "+"
            self.add("Substitute the approach value.", L(f.subs(x, a)))
            g = s.cancel(f)
            if f != g:
                self.add("Cancel common factors near the approach point.", L(g))
            num, den = s.fraction(g)
            if zero(num.subs(x, a)) and zero(den.subs(x, a)) and s.diff(den, x) != 0:
                self.add(
                    "For this 0/0 form compare the derivatives of numerator and denominator.",
                    L(s.diff(num, x) / s.diff(den, x)),
                )
            if sign == "+-":
                left, right = [s.limit(g, x, a, dir=d) for d in ("-", "+")]
                self.add(
                    "Compare left and right limits.",
                    L(left) + r"\quad\text{and}\quad " + L(right),
                )
                if left != right:
                    return self.finish(r"\text{No two-sided limit}")
            ans = s.limit(g, x, a, dir=sign)
            require(not ans.has(s.Limit), "Unable to evaluate this limit.")
            return self.finish(L(ans))
        if self.mode == "derivative":
            order = int(self.options.get("order", 1))
            require(1 <= order <= 5, "Choose an order from 1 to 5.")
            for n in range(order):
                if f.is_Add:
                    self.add(
                        "Differentiate each term separately.",
                        r"\frac{d}{d" + L(x) + "}" + L(f),
                    )
                for term in s.Add.make_args(f)[:9]:
                    if term.is_Mul:
                        fs = term.as_ordered_factors()
                        a, b = fs[0], s.Mul(*fs[1:])
                        self.add(
                            "Use the product rule.",
                            L(s.Derivative(term, x, evaluate=False))
                            + "="
                            + L(s.diff(a, x) * b)
                            + " + "
                            + L(a * s.diff(b, x)),
                        )
                    elif term.is_Pow and term.exp.is_number:
                        self.add(
                            "Apply the power rule and multiply by the inner derivative.",
                            L(s.Derivative(term, x, evaluate=False))
                            + "="
                            + L(s.diff(term, x)),
                        )
                    elif term.is_Function and len(term.args) == 1:
                        u = term.args[0]
                        self.add(
                            "Use the chain rule with this inner function.",
                            r"u=" + L(u) + r",\quad u^\prime=" + L(s.diff(u, x)),
                        )
                    else:
                        self.add(
                            "Differentiate this term.",
                            L(s.Derivative(term, x, evaluate=False))
                            + "="
                            + L(s.diff(term, x)),
                        )
                f = s.diff(f, x)
                self.add("Combine the terms for derivative " + str(n + 1) + ".", L(f))
            return self.finish(L(s.simplify(f)))
        self.add("Look for an antiderivative.", L(s.Integral(f, x)))
        if f.is_polynomial(x):
            self.add(
                "Apply the power rule to each term.",
                r"\int x^n\,dx=\frac{x^{n+1}}{n+1},\quad n\ne-1",
            )
            for term in s.Add.make_args(s.expand(f))[:10]:
                self.add(
                    "Integrate this term.",
                    L(s.Integral(term, x)) + "=" + L(s.integrate(term, x)),
                )
        elif f.is_rational_function(x):
            self.add("Decompose into simpler fractions.", L(s.apart(f, x)))
        else:
            from sympy.integrals.manualintegrate import integral_steps

            rule = integral_steps(f, x)

            def explain(r, depth=0):
                if depth > 4:
                    return
                if hasattr(r, "alternatives") and r.alternatives:
                    return explain(r.alternatives[0], depth + 1)
                if hasattr(r, "u_func"):
                    self.add(
                        "Substitute the inner expression.",
                        r"u="
                        + L(r.u_func)
                        + r",\quad du="
                        + L(s.diff(r.u_func, x))
                        + r"\,d"
                        + L(x),
                    )
                if hasattr(r, "u") and hasattr(r, "dv"):
                    self.add(
                        "Integrate by parts using ∫u dv = uv − ∫v du.",
                        r"u=" + L(r.u) + r",\quad dv=" + L(r.dv) + r"\,d" + L(x),
                    )
                if hasattr(r, "substep") and r.substep:
                    self.add(
                        "Integrate the transformed expression.", L(r.substep.integrand)
                    )
                    explain(r.substep, depth + 1)

            explain(rule)
        F = s.integrate(f, x)
        require(
            not F.has(s.Integral),
            "No explicit antiderivative found. Try splitting the integral.",
        )
        self.add("Combine the antiderivative terms.", L(F))
        if zero(s.diff(F, x) - f):
            self.add("Differentiate to check.", L(s.diff(F, x)) + "=" + L(f))
        if (
            str(self.options.get("lower", "")).strip()
            or str(self.options.get("upper", "")).strip()
        ):
            low = self.value("lower")
            high = self.value("upper")
            ans = s.integrate(f, (x, low, high))
            require(
                not ans.has(s.Integral, s.nan, s.zoo),
                "The integral may be undefined. Check its bounds.",
            )
            if ans.is_finite:
                self.add(
                    "Evaluate the definite integral over the supplied bounds.",
                    L(s.Integral(f, (x, low, high))) + "=" + L(ans),
                )
            return self.finish(L(ans))
        return self.finish(
            L(F) + " + C",
            "C is an arbitrary constant. Use intervals on which the original function is defined.",
        )

    def ode(self):
        require(self.x == s.Symbol("x"), "Use x for the independent variable.")
        raw = (
            self.lines[0]
            .replace("′", "'")
            .replace("″", "''")
            .replace("y(x)", "y")
            .replace("y''", "Q")
            .replace("y'", "P")
        )
        require(
            "P" in raw or "Q" in raw, "Use y, y′ and y′′ with a straight apostrophe."
        )
        a, b = parse_eq(raw, self.restrictions)
        x = self.x
        y = s.Function("y")(x)
        v, p, q = s.symbols("y P Q")
        t = s.expand(a - b)
        require(
            t.is_polynomial(v, p, q) and s.Poly(t, v, p, q).total_degree() == 1,
            "Use a linear first or second order differential equation.",
        )
        A, B, C = t.coeff(q), t.coeff(p), t.coeff(v)
        g = -t.subs({v: 0, p: 0, q: 0})
        eq = t.subs({v: y, p: y.diff(x), q: y.diff(x, 2)})
        self.add("Bring all terms to one side.", L(eq) + "=0")
        if A == 0 and B != 0:
            self.add(
                "Divide by the leading coefficient.",
                L(y.diff(x) + C / B * y) + "=" + L(g / B),
            )
            M = s.simplify(s.exp(s.integrate(C / B, x)))
            self.add(
                "Find the integrating factor.",
                r"\mu=e^{\int " + L(C / B) + r"\,dx}=" + L(M),
            )
            self.add(
                "Integrate the resulting product derivative.",
                L(M * y) + "=" + L(s.Integral(M * g / B, x)) + "+C_1",
            )
        else:
            require(
                not any(x in c.free_symbols for c in (A, B, C)),
                "Second order mode supports constant coefficients.",
            )
            r = s.Symbol("r")
            eqr = A * r**2 + B * r + C
            self.add("Build the characteristic polynomial.", L(eqr) + "=0")
            self.add("Find the characteristic roots.", L(s.solve(eqr, r)))
            if g != 0:
                self.add("Add a particular solution for this forcing term.", L(g))
        result = s.dsolve(eq, y)
        require(
            isinstance(result, s.Equality) and not result.has(s.Integral),
            "No explicit solution found.",
        )
        self.add("Combine the solution terms.", L(result))
        require(
            zero(eq.subs(y, result.rhs).doit()), "This solution could not be verified."
        )
        return self.finish(
            L(result), "Verified by substitution into the differential equation."
        )


def calculate(options):
    try:
        return Lesson(options).run()
    except InputError as e:
        return {"error": str(e)}
    except Exception:
        return {
            "error": "Could not solve that form. Check the syntax, domain and variable, or use a simpler expression."
        }


if __name__ == "__main__":
    print(json.dumps(calculate(json.load(sys.stdin))))
