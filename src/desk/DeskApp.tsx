// The owner desk: the signed-in back end of the public site. Loaded lazily so visitors to
// the public pages never download Supabase auth or the desk views.
import App from "../App";
import { AuthProvider } from "../auth/AuthProvider";
import { ToastProvider } from "../components/Toast";
import "../styles.css";

export default function DeskApp() {
  return (
    <ToastProvider>
      <AuthProvider>
        <App />
      </AuthProvider>
    </ToastProvider>
  );
}
