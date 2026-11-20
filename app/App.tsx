import { Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { HomePage } from './routes/HomePage';
import { McuLabPage } from './routes/McuLabPage';
import { LogicLabPage } from './routes/LogicLabPage';
import { NotFoundPage } from './routes/NotFoundPage';

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="mcu/*" element={<McuLabPage />} />
        <Route path="logic/*" element={<LogicLabPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
