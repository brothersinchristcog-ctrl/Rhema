import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

interface ProfileDrawerActionsValue {
  openDrawer: () => void;
  closeDrawer: () => void;
}

interface ProfileDrawerContextValue extends ProfileDrawerActionsValue {
  isOpen: boolean;
}

const ProfileDrawerStateContext = createContext<boolean>(false);
const ProfileDrawerActionsContext = createContext<ProfileDrawerActionsValue | null>(null);

export const ProfileDrawerProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(false);

  const openDrawer = useCallback(() => setIsOpen(true), []);
  const closeDrawer = useCallback(() => setIsOpen(false), []);

  const actions = useMemo(
    () => ({ openDrawer, closeDrawer }),
    [openDrawer, closeDrawer]
  );

  return (
    <ProfileDrawerActionsContext.Provider value={actions}>
      <ProfileDrawerStateContext.Provider value={isOpen}>
        {children}
      </ProfileDrawerStateContext.Provider>
    </ProfileDrawerActionsContext.Provider>
  );
};

/**
 * Subscribe ONLY to stable drawer actions (zero re-renders when drawer opens/closes).
 */
export const useProfileDrawerActions = () => {
  return useContext(ProfileDrawerActionsContext);
};

/**
 * Subscribe to both drawer open state and actions (used by ProfileDrawerOverlay).
 */
export const useProfileDrawer = (): ProfileDrawerContextValue | null => {
  const actions = useContext(ProfileDrawerActionsContext);
  const isOpen = useContext(ProfileDrawerStateContext);
  if (!actions) return null;
  return {
    isOpen,
    openDrawer: actions.openDrawer,
    closeDrawer: actions.closeDrawer,
  };
};
