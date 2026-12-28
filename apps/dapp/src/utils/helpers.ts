export const noop = () => {};

export const asyncNoop = async () => {};

// Continuously compounded rate
export const aprToApy = (rate: number) => {
  return Math.pow(1 + rate / 365, 365) - 1;
};
