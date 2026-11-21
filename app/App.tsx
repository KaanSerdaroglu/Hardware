import { Suspense, lazy } from 'react';
import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './routes/HomePage';
import { LogicLabPage } from './routes/LogicLabPage';
import { NotFoundPage } from './routes/NotFoundPage';
import { ToursPage } from './routes/ToursPage';

const AskPage = lazy(() => import('./routes/AskPage').then((m) => ({ default: m.AskPage })));
const McuLabPage = lazy(() =>
  import('./routes/McuLabPage').then((m) => ({ default: m.McuLabPage })),
);
const ChipPage = lazy(() => import('./routes/ChipPage').then((m) => ({ default: m.ChipPage })));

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
        <Route
          path="mcu/chip/:chipId"
          element={
            <Suspense fallback={<p className="page placeholder">Loading the chip…</p>}>
              <ChipPage />
            </Suspense>
          }
        />
        <Route path="tours" element={<ToursPage />} />
        <Route path="logic/*" element={<LogicLabPage />} />
        <Route
          path="ask"
          element={
            <Suspense fallback={<p className="page placeholder">Loading Ask…</p>}>
              <AskPage />
            </Suspense>
          }
        />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
