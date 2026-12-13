export const environment = {
  production: true,
  API_URL: 'https://plannerapi.akijbashir.com/api/',
  /**
   * Machine-busy check on planning step cards: true = check the chosen machines for
   * clashing jobs (status, busy dialog, saving blocked while busy); false = no check.
   */
  MACHINE_BUSY_CHECK: true,
};
