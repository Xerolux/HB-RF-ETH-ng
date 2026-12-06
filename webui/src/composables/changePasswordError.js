/**
 * Localized text for a rejected password change.
 *
 * The firmware answers with JSON `{ success: false, error: <code> }` and a
 * 4xx status. Mapping the code keeps axios's raw "Request failed with status
 * code 403" off the screen; unknown codes fall back to the generic message.
 */
const ERROR_KEYS = {
  current_password_required: 'changePassword.currentPasswordRequired',
  current_password_incorrect: 'changePassword.currentPasswordIncorrect',
  invalid_new_password: 'changePassword.passwordTooShort',
  unauthorized: 'changePassword.sessionExpired',
  invalid_request: 'changePassword.changeError'
}

export const changePasswordErrorText = (error, t) => {
  const data = error?.response?.data
  const code = data && typeof data === 'object' ? data.error : null
  return t(ERROR_KEYS[code] || 'changePassword.changeError')
}
