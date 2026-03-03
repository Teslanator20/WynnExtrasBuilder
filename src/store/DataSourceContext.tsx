import { createContext, useContext } from 'react'
import type { DataSource } from './dataStore'

export const DataSourceContext = createContext<DataSource>('production')

export function useDataSource(): DataSource {
  return useContext(DataSourceContext)
}
