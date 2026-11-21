import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './routes/HomePage';
import { LogicLabPage } from './routes/LogicLabPage';
import { NotFoundPage } from './routes/NotFoundPage';

const McuLabPage = lazy(() =>
  import('./routes/McuLabPage').then((m) => ({ default: m.McuLabPage })),
);

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route
          path="mcu/*"
          element={
            <Suspense fallback={<p className="page placeholder">Loading the lab…</p>}>
              <McuLabPage />
            </Suspense>
          }
        />
        <Route path="logic/*" element={<LogicLabPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
