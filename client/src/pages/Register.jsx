import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage, getFieldErrors } from "../utils/errors";
import { registerFormSchema } from "../schemas/authSchema";
import AuthLayout from "../components/AuthLayout";
import PasswordInput from "../components/PasswordInput";

export default function Register({ roleType = "purchaser" }) {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const fixedRole = roleType === "editor" ? "editor" : "purchaser";
  const isAuthor = fixedRole === "editor";

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
    setErrors((er) => ({ ...er, [e.target.name]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const parsed = registerFormSchema.safeParse({ ...form, role: fixedRole });
    if (!parsed.success) {
      const fe = {};
      parsed.error.issues.forEach((i) => {
        if (!fe[i.path[0]]) fe[i.path[0]] = i.message;
      });
      setErrors(fe);
      return;
    }

    setLoading(true);
    try {
      await register(parsed.data.name, parsed.data.email, parsed.data.password, fixedRole);
      toast.success(
        isAuthor
          ? "Author account created successfully! Please sign in."
          : "Reader account created successfully! Please sign in."
      );
      navigate("/login", { replace: true });
    } catch (err) {
      const fe = getFieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else setError(getErrorMessage(err, "Registration failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout>
      <form onSubmit={handleSubmit} noValidate>
        <div
          style={{
            display: "inline-block",
            fontSize: "0.72rem",
            fontWeight: 800,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            padding: "4px 10px",
            borderRadius: 999,
            background: isAuthor ? "rgba(56, 189, 248, 0.14)" : "rgba(16, 185, 129, 0.14)",
            color: isAuthor ? "#0284c7" : "#059669",
            marginBottom: 10,
          }}
        >
          {isAuthor ? "Author & Publishing Studio" : "Reader Account · 100 Starter Credits"}
        </div>

        <h2 style={{ fontSize: "1.75rem", fontWeight: 800, marginBottom: 4, color: "var(--text)" }}>
          {isAuthor ? "Create Author Account" : "Create Reader Account"}
        </h2>
        <p className="sub" style={{ color: "var(--muted)", marginBottom: 20 }}>
          {isAuthor
            ? "Write, customize reader themes, and publish e-books on ReadHub."
            : "Join ReadHub to rent, buy, and read digital e-books."}
        </p>

        {error && <div className="alert-error">{error}</div>}

        <div className="field">
          <label htmlFor="name">{isAuthor ? "Author / Pen Name" : "Full name"}</label>
          <input
            id="name"
            name="name"
            type="text"
            placeholder={isAuthor ? "e.g. Jane Doe" : "e.g. Arpit Thakur"}
            value={form.name}
            onChange={handleChange}
            autoComplete="name"
            required
          />
          {errors.name && <span className="error-text">{errors.name}</span>}
        </div>

        <div className="field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            placeholder="you@example.com"
            value={form.email}
            onChange={handleChange}
            autoComplete="email"
            required
          />
          {errors.email && <span className="error-text">{errors.email}</span>}
        </div>

        <div className="field">
          <label htmlFor="password">Password</label>
          <PasswordInput
            id="password"
            name="password"
            placeholder="Create a strong password"
            value={form.password}
            onChange={handleChange}
            autoComplete="new-password"
            required
          />
          <span className="hint">At least 8 chars with uppercase, lowercase, number &amp; symbol</span>
          {errors.password && <span className="error-text">{errors.password}</span>}
        </div>

        <div className="field">
          <label htmlFor="confirmPassword">Confirm password</label>
          <PasswordInput
            id="confirmPassword"
            name="confirmPassword"
            placeholder="Re-enter your password"
            value={form.confirmPassword}
            onChange={handleChange}
            autoComplete="new-password"
            required
          />
          {errors.confirmPassword && <span className="error-text">{errors.confirmPassword}</span>}
        </div>

        <button
          type="submit"
          className="btn btn-neon btn-block"
          disabled={loading}
          style={{ marginTop: 10, padding: "12px" }}
        >
          {loading
            ? "Creating account..."
            : isAuthor
            ? "Create Author Account"
            : "Create Reader Account"}
        </button>

        <p className="foot" style={{ textAlign: "center", marginTop: 16, fontSize: "14px", color: "var(--muted)" }}>
          Already have an account?{" "}
          <Link to="/login" style={{ color: "var(--primary)", fontWeight: 700 }}>
            Sign in
          </Link>
        </p>

        <p style={{ textAlign: "center", marginTop: 8, fontSize: "13px", color: "var(--muted)" }}>
          {isAuthor ? (
            <>
              Want to read books instead?{" "}
              <Link to="/register/reader" style={{ color: "var(--text)", fontWeight: 600, textDecoration: "underline" }}>
                Sign up as Reader
              </Link>
            </>
          ) : (
            <>
              Want to publish your books?{" "}
              <Link to="/register/author" style={{ color: "var(--text)", fontWeight: 600, textDecoration: "underline" }}>
                Sign up as Author
              </Link>
            </>
          )}
        </p>
      </form>
    </AuthLayout>
  );
}