import { Link, Route, Routes } from "react-router";
import { ClientPage } from "./pages/ClientPage";
import { ClientsPage } from "./pages/ClientsPage";

export function App() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-6">
      <header className="mb-6 border-b border-slate-200 pb-4">
        <Link to="/" className="text-xl font-semibold text-slate-900">
          Client &amp; Task Tracker
        </Link>
      </header>

      <Routes>
        <Route path="/" element={<ClientsPage />} />
        <Route path="/clients/:id" element={<ClientPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="py-8 text-center">
      <p className="text-slate-600">This page does not exist.</p>
      <Link to="/" className="mt-2 inline-block text-blue-700 hover:underline">
        Back to clients
      </Link>
    </div>
  );
}
