import { createContext, useContext } from 'react'
import { guestDb } from './data'

export const StudyStorage = createContext(guestDb)
export const useStudyDb = () => useContext(StudyStorage)
