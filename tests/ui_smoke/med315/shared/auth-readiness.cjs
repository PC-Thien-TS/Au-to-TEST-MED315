'use strict';

async function retryInitialReadiness(attempt, classify, onAttempt, maxAttempts = 3) {
  for (let number = 1; number <= maxAttempts; number++) {
    try {
      const result = await attempt(number);
      onAttempt(number, 'READY');
      return result;
    } catch (error) {
      const category = await classify(error, number);
      onAttempt(number, category);
      if (category !== 'ENVIRONMENT_TRANSIENT' || number === maxAttempts) throw error;
    }
  }
}

module.exports = { retryInitialReadiness };
