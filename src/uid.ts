import { createContext, useContext } from 'react';

/** The Firebase user (anonymous). Groups need it; your own money does not. */
export const UidContext = createContext<{ uid: string | null; error: string | null }>({ uid: null, error: null });
export const useUidCtx = () => useContext(UidContext);
