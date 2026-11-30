import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getErrorMessage, getFieldErrors } from "../utils/errors";
import { registerFormSchema } from "../schemas/authSchema";
import AuthLayout from "../components/AuthLayout";
import PasswordInput from "../components/PasswordInput";

export default function Register() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "purchaser", // Default Reader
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

  const handleRoleSelect = (selectedRole) => {
    setForm((f) => ({ ...f, role: selectedRole }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const parsed = registerFormSchema.safeParse(form);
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
      await register(parsed.data.name, parsed.data.email, parsed.data.password, form.role);
      toast.success("Account created successfully! Please sign in.");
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
        <h2 style={{ fontSize: "1.75rem", fontWeight: 800, marginBottom: 4, color: "var(--text)" }}>
          Create account
        </h2>
        <p className="sub" style={{ color: "var(--muted)", marginBottom: 20 }}>
          Join ReadHub digital bookstore in under a minute.
        </p>

        {error && <div className="alert-error">{error}</div>}

        {/* ── High-Contrast Role Selector: Reader vs Author / Editor ── */}
        <div style={{ marginBottom: 20 }}>
          <label style={{ fontSize: "12px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.05em", display: "block", marginBottom: 8 }}>
            I want to join as:
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
            {/* Reader Card */}
            <button
              type="button"
              onClick={() => handleRoleSelect("purchaser")}
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                border: form.role === "purchaser" ? "2px solid #C8FF3D" : "1px solid var(--border)",
                background: form.role === "purchaser" ? "rgba(200, 255, 61, 0.12)" : "var(--soft-2)",
                color: form.role === "purchaser" ? "var(--text)" : "var(--muted)",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                transition: "all 0.15s ease",
                boxShadow: form.role === "purchaser" ? "0 0 14px rgba(200, 255, 61, 0.25)" : "none",
              }}
            >
              <span style={{ fontSize: "20px" }}>📖</span>
              <span style={{ fontWeight: 800, color: form.role === "purchaser" ? "var(--text)" : "inherit" }}>
                Reader
              </span>
              <span style={{ fontSize: "11px", fontWeight: 500, opacity: 0.8 }}>Read & Rent Books</span>
            </button>

            {/* Author / Editor Card */}
            <button
              type="button"
              onClick={() => handleRoleSelect("editor")}
              style={{
                padding: "12px 14px",
                borderRadius: 12,
                border: form.role === "editor" ? "2px solid #C8FF3D" : "1px solid var(--border)",
                background: form.role === "editor" ? "rgba(200, 255, 61, 0.12)" : "var(--soft-2)",
                color: form.role === "editor" ? "var(--text)" : "var(--muted)",
                fontWeight: 700,
                fontSize: "13px",
                cursor: "pointer",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 4,
                transition: "all 0.15s ease",
                boxShadow: form.role === "editor" ? "0 0 14px rgba(200, 255, 61, 0.25)" : "none",
              }}
            >
              <span style={{ fontSize: "20px" }}>✍️</span>
              <span style={{ fontWeight: 800, color: form.role === "editor" ? "var(--text)" : "inherit" }}>
                Author / Editor
              </span>
              <span style={{ fontSize: "11px", fontWeight: 500, opacity: 0.8 }}>Write & Publish</span>
            </button>
          </div>
        </div>

        {/* ── Full Name Field ── */}
        <div className="field">
          <label htmlFor="name">Full name</label>
          <input
            id="name"
            name="name"
            type="text"
            placeholder="e.g. Jane Doe"
            value={form.name}
            onChange={handleChange}
            autoComplete="name"
            required
          />
          {errors.name && <span className="error-text">{errors.name}</span>}
        </div>

        {/* ── Email Field ── */}
        <div className="field">
          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            placeholder="jane@example.com"
            value={form.email}
            onChange={handleChange}
            autoComplete="email"
            required
          />
          {errors.email && <span className="error-text">{errors.email}</span>}
        </div>

        {/* ── Password Field (Fixed Label & Container) ── */}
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
          <span className="hint">At least 8 chars with uppercase, lowercase, number & symbol</span>
          {errors.password && <span className="error-text">{errors.password}</span>}
        </div>

        {/* ── Confirm Password Field (Fixed Label & Container) ── */}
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

        {/* ── Submit Button ── */}
               {/* ── Submit Button ── */}
        <button
          type="submit"
          className="btn btn-neon btn-block"
          disabled={loading}
          style={{ marginTop: 10, padding: "12px" }}
        >
          {loading
            ? "Creating account..."
            : form.role === "editor"
            ? "Create Author Account"
            : "Create Reader Account"}
        </button>

        <p className="foot" style={{ textAlign: "center", marginTop: 16, fontSize: "14px", color: "var(--muted)" }}>
          Already have an account? <Link to="/login" style={{ color: "#C8FF3D", fontWeight: 700 }}>Sign in</Link>
        </p>
      </form>
    </AuthLayout>
  );
}