import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './routes/HomePage';
import { NotFoundPage } from './routes/NotFoundPage';
import { ToursPage } from './routes/ToursPage';

const AskPage = lazy(() => import('./routes/AskPage').then((m) => ({ default: m.AskPage })));
const McuLabPage = lazy(() =>
  import('./routes/McuLabPage').then((m) => ({ default: m.McuLabPage })),
);
const LogicLabPage = lazy(() =>
  import('./routes/LogicLabPage').then((m) => ({ default: m.LogicLabPage })),
);
const LicencesPage = lazy(() =>
  import('./routes/LicencesPage').then((m) => ({ default: m.LicencesPage })),
);
const ChipPage = lazy(() => import('./routes/ChipPage').then((m) => ({ default: m.ChipPage })));
const CircuitProjectPage = lazy(() =>
  import('./routes/CircuitProjectPage').then((m) => ({ default: m.CircuitProjectPage })),
);

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route
          path="circuits"
          element={
            <Suspense fallback={<p className="page placeholder">Loading circuit projects…</p>}>
              <CircuitProjectPage />
            </Suspense>
          }
        />
        <Route
          path="mcu/*"
          element={
            <Suspense fallback={<p className="page placeholder">Loading the lab…</p>}>
              <McuLabPage />
            </Suspense>
          }
        />
        <Route
          path="mcu/chip/:chipId"
          element={
            <Suspense fallback={<p className="page placeholder">Loading the chip…</p>}>
              <ChipPage />
            </Suspense>
          }
        />
        <Route
          path="pico/*"
          element={
            <Suspense fallback={<p className="page placeholder">Loading the lab…</p>}>
              <McuLabPage />
            </Suspense>
          }
        />
        <Route
          path="pico/chip/:chipId"
          element={
            <Suspense fallback={<p className="page placeholder">Loading the chip…</p>}>
              <ChipPage />
            </Suspense>
          }
        />
        <Route path="tours" element={<ToursPage />} />
        <Route
          path="logic/*"
          element={
            <Suspense fallback={<p className="page placeholder">Loading the logic lab…</p>}>
              <LogicLabPage />
            </Suspense>
          }
        />
        <Route
          path="ask"
          element={
            <Suspense fallback={<p className="page placeholder">Loading Ask…</p>}>
              <AskPage />
            </Suspense>
          }
        />
        <Route
          path="licences"
          element={
            <Suspense fallback={<p className="page placeholder">Loading…</p>}>
              <LicencesPage />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
