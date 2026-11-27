import { useEffect, useRef } from "react";
import { bootSohbet } from "./sohbet";

export default function App() {
  const appRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (appRef.current) {
      bootSohbet(appRef.current);
    }
  }, []);

  return (
    <div id="app" ref={appRef}>
      <p className="empty" style={{ marginTop: "40vh" }}>
        Yükleniyor…
      </p>
    </div>
  );
}
