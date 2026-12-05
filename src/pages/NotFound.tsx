import { Link } from "react-router-dom";
import { Perch } from "../components/Graphics";

export default function NotFound() {
  return (
    <div className="narrow empty">
      <Perch variant="lost" />
      <h1 style={{ fontSize: 30, marginTop: 16 }}>This page flew off</h1>
      <p className="muted">Check the link you were sent.</p>
      <Link className="btn btn-ghost" to="/">Go home</Link>
    </div>
  );
}
