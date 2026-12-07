(() => {
  const form = document.querySelector('#registration-form');
  if (!form) return;

  const password = form.elements.namedItem('password');
  const confirmation = form.elements.namedItem('confirmPassword');
  const encoder = new TextEncoder();

  function validatePasswords() {
    const invalidLength = [...password.value].length < 8 || encoder.encode(password.value).length > 72;
    password.setCustomValidity(password.value && (invalidLength || !password.value.trim())
      ? 'Use at least 8 characters and at most 72 bytes.' : '');
    confirmation.setCustomValidity(confirmation.value && confirmation.value !== password.value
      ? 'Passwords must match exactly.' : '');
  }

  password.addEventListener('input', validatePasswords);
  confirmation.addEventListener('input', validatePasswords);
  form.addEventListener('submit', (event) => {
    validatePasswords();
    if (!form.reportValidity()) event.preventDefault();
  });
})();
