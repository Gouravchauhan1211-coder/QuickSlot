import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { BookingPage } from "./pages/BookingPage";
import { ConfirmationPage } from "./pages/ConfirmationPage";
import { AdminPage } from "./pages/AdminPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<BookingPage />} />
        <Route path="/student" element={<BookingPage />} />
        <Route path="/book" element={<BookingPage />} />
        <Route
          path="/confirmation/:bookingCode"
          element={<ConfirmationPage />}
        />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<Navigate to="/student" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
export default App;
