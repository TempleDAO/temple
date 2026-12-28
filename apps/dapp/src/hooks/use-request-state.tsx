import { useState, useCallback, useRef, useEffect } from 'react';
import { Nullable, Maybe } from 'types/util';
import useIsMounted from 'hooks/use-is-mounted';

type Request<T, Args extends unknown[]> =
  | ((...args: Args) => Promise<T>)
  | (() => Promise<T>);

type RequestResponseState = {
  isLoading: boolean;
  error: Nullable<Error>;
};

type UseRequestStateReturnType<T, Args extends unknown[]> = [
  Request<Maybe<T>, Args>,
  RequestResponseState,
];

const useRequestState = <Resp, Args extends unknown[]>(
  request: Request<Resp, Args>
): UseRequestStateReturnType<Resp, Args> => {
  const isMounted = useIsMounted();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Nullable<Error>>(null);
  const requestRef = useRef(request);

  useEffect(() => {
    // Keep ref consistent with latest function passed in.
    requestRef.current = request;
  }, [request, requestRef]);

  const wrappedRequest = useCallback(
    async (...args: Args) => {
      setError(null);
      setIsLoading(true);

      let response: Maybe<Resp>;
      try {
        response = await requestRef.current(...args);
      } catch (error) {
        if (isMounted.current) {
          setError(error as Error);
        }
      } finally {
        if (isMounted.current) {
          setIsLoading(false);
        }
      }

      return response;
    },
    [requestRef, setIsLoading, setError, isMounted]
  );

  return [
    wrappedRequest,
    {
      isLoading,
      error,
    },
  ];
};

export default useRequestState;
