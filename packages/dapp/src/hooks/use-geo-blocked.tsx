import { useEffect, useState } from 'react';

const IS_DEVELOPMENT = import.meta.env.MODE == 'development';

export const useGeoBlocked = () => {
  const [isBlocked, setIsBlocked] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkBlocked = async () => {
      const blocked = await fetch(
        `https://${window.location.host}/api/geoblock`
      )
        .then((res) => res.json())
        .then((res) => res.blocked)
        .catch((err: unknown) => {
          console.log('geoblock error:', err);
          if (IS_DEVELOPMENT) return false; // don't block users on dev
          return true;
        });
      setIsBlocked(blocked);
      setLoading(false);
    };
    void checkBlocked();
  }, []);

  return {
    isBlocked,
    loading,
  };
};
