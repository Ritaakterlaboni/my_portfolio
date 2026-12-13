import { useCallback, useEffect, useState } from 'react';
import {
  deleteAdminRecord,
  getAdminCollection,
  saveAdminRecord,
} from '../services/adminDataService';

function getErrorMessage(error) {
  return error instanceof Error ? error.message : 'Unable to complete this demo data operation.';
}

export default function useAdminCollection(collection) {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const records = await getAdminCollection(collection);
      setItems(records);
    } catch (loadError) {
      setError(getErrorMessage(loadError));
    } finally {
      setIsLoading(false);
    }
  }, [collection]);

  useEffect(() => {
    let active = true;
    setIsLoading(true);
    setError('');
    getAdminCollection(collection)
      .then((records) => {
        if (active) setItems(records);
      })
      .catch((loadError) => {
        if (active) setError(getErrorMessage(loadError));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [collection]);

  const save = useCallback(
    async (record) => {
      setError('');
      try {
        const savedRecord = await saveAdminRecord(collection, record);
        setItems((current) => {
          const exists = current.some((item) => item.id === savedRecord.id);
          return exists
            ? current.map((item) => (item.id === savedRecord.id ? savedRecord : item))
            : [savedRecord, ...current];
        });
        return true;
      } catch (saveError) {
        setError(getErrorMessage(saveError));
        return false;
      }
    },
    [collection]
  );

  const remove = useCallback(
    async (id) => {
      setError('');
      try {
        await deleteAdminRecord(collection, id);
        setItems((current) => current.filter((item) => item.id !== id));
        return true;
      } catch (removeError) {
        setError(getErrorMessage(removeError));
        return false;
      }
    },
    [collection]
  );

  return { items, isLoading, error, setError, reload, save, remove };
}
