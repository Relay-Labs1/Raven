import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout, ReceiverLayout } from "./components/Layout";
import Home from "./pages/Home";
import Manage from "./pages/Manage";
import NotFound from "./pages/NotFound";
import Receiver from "./pages/Receiver";
import Sent from "./pages/Sent";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="sent" element={<Sent />} />
          <Route path="t/:slug/manage" element={<Manage />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route element={<ReceiverLayout />}>
          <Route path="t/:slug" element={<Receiver />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
