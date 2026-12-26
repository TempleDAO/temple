const ENV = import.meta.env;

export const noop = () => {};

export const asyncNoop = async () => {};

export const isDevelopmentEnv = () => {
  return ENV.VITE_ENV === 'preview';
};

// Continuously compounded rate
export const aprToApy = (rate: number) => {
  return Math.pow(1 + rate / 365, 365) - 1;
};
