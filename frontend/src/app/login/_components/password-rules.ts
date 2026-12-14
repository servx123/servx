// Password rules for new accounts, as set in the redesign spec.
// The server still checks the minimum length; these rules are shown and enforced in the form.
export const PASSWORD_RULES = [
  { id: 'length', label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { id: 'upper', label: 'One uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'One lowercase letter', test: (p: string) => /[a-z]/.test(p) },
  { id: 'number', label: 'One number', test: (p: string) => /[0-9]/.test(p) },
  { id: 'special', label: 'One special character', test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export function passwordStrength(password: string) {
  const passed = PASSWORD_RULES.filter((r) => r.test(password)).length;
  const total = PASSWORD_RULES.length;
  const label = passed === 0 ? '' : passed < 3 ? 'Weak' : passed < total ? 'Fair' : 'Strong';
  return { passed, total, label };
}

export function passwordIsStrong(password: string) {
  return PASSWORD_RULES.every((r) => r.test(password));
}
