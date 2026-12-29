import { useCallback, useEffect, useState } from 'react';
import Notice from './Notice';
import { ToastContext } from './toastContext';
import styles from './Toast.module.css';

export default function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback((text, tone = 'success') => setToast({ text, tone }), []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={show}>
      {children}
      <div className={styles.region} aria-live="polite">
        {toast && (
          <div className={styles.toast}>
            <Notice tone={toast.tone} solid={toast.tone !== 'danger'}>
              {toast.text}
            </Notice>
          </div>
        )}
      </div>
    </ToastContext>
  );
}
