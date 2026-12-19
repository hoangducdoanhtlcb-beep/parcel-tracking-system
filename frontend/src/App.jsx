import React, { useState, useEffect, useRef } from "react";
import {
  Package,
  Truck,
  MapPin,
  Clock,
  CheckCircle2,
  XCircle,
  Warehouse,
  Search,
  Plus,
  LogOut,
  ShieldCheck,
  User,
  Bell,
  Radio,
  AlertTriangle,
  Wifi,
  Copy,
  Check,
  RefreshCw,
} from "lucide-react";

const DEFAULT_API_BASE = "http://localhost:5066";
const DEFAULT_WS_BASE = "ws://localhost:5229";

const STATUS_CONFIG = {
  Created: {
    label: "Created",
    viLabel: "Mới tạo",
    badgeClass: "bg-slate-100 text-slate-700 border-slate-300",
    dotClass: "bg-slate-500 ring-slate-200",
    icon: Package,
  },
  InTransit: {
    label: "InTransit",
    viLabel: "Đang vận chuyển",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    dotClass: "bg-blue-600 ring-blue-200",
    icon: Truck,
  },
  AtHub: {
    label: "AtHub",
    viLabel: "Tại kho trung chuyển",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
    dotClass: "bg-amber-500 ring-amber-200",
    icon: Warehouse,
  },
  Delivered: {
    label: "Delivered",
    viLabel: "Giao thành công",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-600 ring-emerald-200",
    icon: CheckCircle2,
  },
  Failed: {
    label: "Failed",
    viLabel: "Giao thất bại",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-600 ring-rose-200",
    icon: XCircle,
  },
};

const ALL_STATUSES = ["Created", "InTransit", "AtHub", "Failed", "Delivered"];

const INITIAL_MOCK_SHIPMENTS = {
  "TRK-20261217-8492A1": {
    trackingCode: "TRK-20261217-8492A1",
    sender: "Kho Thái Nguyên",
    receiver: "Trần Minh Hoàng - Cầu Giấy, Hà Nội",
    location: "Hub Trung chuyển Cầu Giấy - Hà Nội",
    status: "AtHub",
    timestamp: "2026-12-17T06:45:00Z",
    events: [
      {
        id: "evt-1",
        trackingCode: "TRK-20261217-8492A1",
        status: "Created",
        previousStatus: null,
        location: "Bưu cục Trung tâm Thái Nguyên",
        note: "Khởi tạo bưu gửi mới trên hệ thống",
        timestamp: "2026-12-17T01:20:00Z",
      },
      {
        id: "evt-2",
        trackingCode: "TRK-20261217-8492A1",
        status: "InTransit",
        previousStatus: "Created",
        location: "Tuyến cao tốc Hà Nội - Thái Nguyên",
        note: "Xe tải xuất phát từ bưu cục Thái Nguyên",
        timestamp: "2026-12-17T03:10:00Z",
      },
      {
        id: "evt-3",
        trackingCode: "TRK-20261217-8492A1",
        status: "AtHub",
        previousStatus: "InTransit",
        location: "Hub Trung chuyển Cầu Giấy - Hà Nội",
        note: "Đã nhập kho phân loại khu vực",
        timestamp: "2026-12-17T06:45:00Z",
      },
    ],
  },
  "TRK-20261217-1055B9": {
    trackingCode: "TRK-20261217-1055B9",
    sender: "Cửa hàng Công nghệ Q1, TP.HCM",
    receiver: "Nguyễn Lan Anh - Hải Châu, Đà Nẵng",
    location: "Phường Thạch Thang, Hải Châu - Đà Nẵng",
    status: "Delivered",
    timestamp: "2026-12-17T07:15:00Z",
    events: [
      {
        id: "evt-10",
        trackingCode: "TRK-20261217-1055B9",
        status: "Created",
        previousStatus: null,
        location: "Bưu cục Quận 1, TP.HCM",
        note: "Tạo đơn thành công",
        timestamp: "2026-12-16T08:00:00Z",
      },
      {
        id: "evt-11",
        trackingCode: "TRK-20261217-1055B9",
        status: "InTransit",
        previousStatus: "Created",
        location: "Kho khai thác Tân Sơn Nhất",
        note: "Vận chuyển đường hàng không",
        timestamp: "2026-12-16T14:30:00Z",
      },
      {
        id: "evt-12",
        trackingCode: "TRK-20261217-1055B9",
        status: "Delivered",
        previousStatus: "InTransit",
        location: "Phường Thạch Thang, Hải Châu - Đà Nẵng",
        note: "Người nhận đã ký xác nhận nhận hàng",
        timestamp: "2026-12-17T07:15:00Z",
      },
    ],
  },
};

function formatDateTime(isoString) {
  if (!isoString) return "—";
  try {
    return new Date(isoString).toLocaleString("vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return isoString;
  }
}

function generateTrackingCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ0123456789";
  let suffix = "";
  for (let i = 0; i < 6; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `TRK-20261217-${suffix}`;
}

function StatusBadge({ status }) {
  const cfg = STATUS_CONFIG[status] || STATUS_CONFIG.Created;
  const Icon = cfg.icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${cfg.badgeClass}`}
    >
      <Icon className="h-3.5 w-3.5" />
      {cfg.label}
      <span className="hidden text-[11px] font-normal opacity-75 sm:inline">
        · {cfg.viLabel}
      </span>
    </span>
  );
}

export default function App() {
  const [mode, setMode] = useState("mock");
  const [session, setSession] = useState(null);

  const [usernameInput, setUsernameInput] = useState("operator");
  const [passwordInput, setPasswordInput] = useState("123456");
  const [authError, setAuthError] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [mockDb, setMockDb] = useState(INITIAL_MOCK_SHIPMENTS);

  const [searchCode, setSearchCode] = useState("TRK-20261217-8492A1");
  const [activeShipment, setActiveShipment] = useState(
    INITIAL_MOCK_SHIPMENTS["TRK-20261217-8492A1"],
  );
  const [activeHistory, setActiveHistory] = useState(
    INITIAL_MOCK_SHIPMENTS["TRK-20261217-8492A1"].events,
  );
  const [searchLoading, setSearchLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const [newSender, setNewSender] = useState("Kho Thái Nguyên");
  const [newReceiver, setNewReceiver] = useState("Lê Thu Hà - Ba Đình, Hà Nội");
  const [newLocation, setNewLocation] = useState(
    "Bưu cục Trung tâm Thái Nguyên",
  );
  const [createLoading, setCreateLoading] = useState(false);

  const [evtCode, setEvtCode] = useState("TRK-20261217-8492A1");
  const [evtStatus, setEvtStatus] = useState("InTransit");
  const [evtLocation, setEvtLocation] = useState(
    "Phường Dịch Vọng, Cầu Giấy - Hà Nội",
  );
  const [evtNote, setEvtNote] = useState(
    "Bưu tá đang giao hàng cho người nhận",
  );
  const [evtLoading, setEvtLoading] = useState(false);

  const [feedback, setFeedback] = useState(null);
  const [liveFeed, setLiveFeed] = useState([
    {
      id: "feed-init",
      trackingCode: "TRK-20261217-8492A1",
      fromStatus: "InTransit",
      toStatus: "AtHub",
      location: "Hub Trung chuyển Cầu Giấy - Hà Nội",
      note: "Đã nhập kho phân loại khu vực",
      timestamp: "2026-12-17T06:45:00Z",
    },
  ]);
  const [wsConnected, setWsConnected] = useState(true);
  const wsRef = useRef(null);

  useEffect(() => {
    if (!session) return;

    if (mode === "mock") {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setWsConnected(true);
      return;
    }

    const codeSuffix = activeShipment?.trackingCode
      ? `/${activeShipment.trackingCode}`
      : "";
    const wsUrl = `${DEFAULT_WS_BASE}/ws/track${codeSuffix}`;
    let socket;
    try {
      socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => setWsConnected(true);
      socket.onclose = () => setWsConnected(false);
      socket.onerror = () => setWsConnected(false);
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          pushLiveEvent({
            trackingCode:
              payload.trackingCode || payload.TrackingCode || "UNKNOWN",
            fromStatus:
              payload.previousStatus || payload.PreviousStatus || null,
            toStatus: payload.status || payload.Status || "Created",
            location: payload.location || payload.Location || "",
            note: payload.note || payload.Note || "Cập nhật qua WebSocket",
            timestamp:
              payload.timestamp ||
              payload.Timestamp ||
              new Date().toISOString(),
          });
        } catch {
          // Bỏ qua thông điệp không phải JSON
        }
      };
    } catch {
      setWsConnected(false);
    }

    return () => {
      if (socket) socket.close();
    };
  }, [mode, session, activeShipment?.trackingCode]);

  function pushLiveEvent(entry) {
    setLiveFeed((prev) => [
      { id: `feed-${Date.now()}-${Math.random()}`, ...entry },
      ...prev.slice(0, 24),
    ]);
  }

  function showFeedback(type, title, message) {
    setFeedback({ type, title, message });
  }

  function quickFillDemo(role) {
    if (role === "Operator") {
      setUsernameInput("operator");
      setPasswordInput("123456");
    } else {
      setUsernameInput("customer");
      setPasswordInput("123456");
    }
    setAuthError("");
  }

  async function handleLogin(e) {
    e.preventDefault();
    setAuthError("");
    setAuthLoading(true);

    try {
      if (mode === "mock") {
        const normalized = usernameInput.trim().toLowerCase();
        if (!normalized) {
          setAuthError("Vui lòng nhập tên đăng nhập.");
          return;
        }
        const role = normalized.includes("operator") ? "Operator" : "Customer";
        setSession({
          username: usernameInput.trim(),
          role,
          token: `mock-jwt-${role.toLowerCase()}-${Date.now()}`,
        });
        showFeedback(
          "success",
          "Đăng nhập thành công (Mock Mode)",
          `Bạn đang sử dụng vai trò ${role}.`,
        );
      } else {
        const res = await fetch(`${DEFAULT_API_BASE}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            username: usernameInput.trim(),
            password: passwordInput,
          }),
        });
        if (!res.ok) {
          throw new Error(
            `Đăng nhập thất bại (HTTP ${res.status}). Kiểm tra tài khoản hoặc TrackingService.`,
          );
        }
        const data = await res.json();
        setSession({
          username: data.username || data.Username || usernameInput.trim(),
          role:
            data.role ||
            data.Role ||
            (usernameInput.toLowerCase().includes("operator")
              ? "Operator"
              : "Customer"),
          token: data.token || data.Token || data.accessToken || "",
        });
        showFeedback(
          "success",
          "Đăng nhập Live API thành công",
          `Đã kết nối tới ${DEFAULT_API_BASE}.`,
        );
      }
    } catch (err) {
      setAuthError(err.message || "Không thể kết nối tới backend.");
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setSession(null);
    setFeedback(null);
  }

  async function handleSearch(e, overrideCode) {
    if (e) e.preventDefault();
    const code = (overrideCode ?? searchCode).trim();
    if (!code) return;

    setSearchLoading(true);
    setFeedback(null);
    try {
      if (mode === "mock") {
        const found = mockDb[code] || mockDb[code.toUpperCase()];
        if (!found) {
          setActiveShipment(null);
          setActiveHistory([]);
          showFeedback(
            "error",
            "404 Not Found",
            `Không tìm thấy bưu gửi có mã "${code}" trong dữ liệu mẫu.`,
          );
          return;
        }
        setActiveShipment(found);
        setActiveHistory(found.events || []);
        setEvtCode(found.trackingCode);
      } else {
        const headers = session?.token
          ? { Authorization: `Bearer ${session.token}` }
          : {};
        const [shipRes, histRes] = await Promise.all([
          fetch(`${DEFAULT_API_BASE}/shipments/${encodeURIComponent(code)}`, {
            headers,
          }),
          fetch(
            `${DEFAULT_API_BASE}/shipments/${encodeURIComponent(code)}/history`,
            { headers },
          ),
        ]);

        if (!shipRes.ok) {
          throw new Error(`Không tìm thấy bưu gửi (HTTP ${shipRes.status}).`);
        }

        const shipData = await shipRes.json();
        const histData = histRes.ok ? await histRes.json() : null;

        const rawEvents = Array.isArray(histData)
          ? histData
          : (histData?.history ??
            histData?.History ??
            histData?.events ??
            histData?.Events ??
            histData?.items ??
            []);

        const normalizedEvents = rawEvents.map((ev, idx) => ({
          id: ev.id ?? ev.Id ?? `evt-${idx}`,
          trackingCode:
            ev.trackingCode ??
            ev.TrackingCode ??
            ev.trackingcode ??
            shipData.trackingCode ??
            code,
          status: ev.status ?? ev.Status ?? "Created",
          previousStatus: ev.previousStatus ?? ev.PreviousStatus ?? null,
          location: ev.location ?? ev.Location ?? "—",
          note: ev.note ?? ev.Note ?? "",
          timestamp: ev.timestamp ?? ev.Timestamp ?? null,
        }));
        const normalizedShipment = {
          trackingCode: shipData.trackingCode ?? shipData.TrackingCode ?? code,
          sender: shipData.sender ?? shipData.Sender ?? "—",
          receiver: shipData.receiver ?? shipData.Receiver ?? "—",
          location: shipData.location ?? shipData.Location ?? "—",
          status: shipData.status ?? shipData.Status ?? "Created",
          timestamp: shipData.timestamp ?? shipData.Timestamp ?? null,
        };

        setActiveShipment(normalizedShipment);
        setActiveHistory(normalizedEvents);
        setEvtCode(normalizedShipment.trackingCode);
      }
    } catch (err) {
      setActiveShipment(null);
      setActiveHistory([]);
      showFeedback("error", "Lỗi tra cứu", err.message);
    } finally {
      setSearchLoading(false);
    }
  }

  async function handleCreateShipment(e) {
    e.preventDefault();
    if (!newSender.trim() || !newReceiver.trim() || !newLocation.trim()) {
      showFeedback(
        "error",
        "Thiếu thông tin",
        "Vui lòng điền đầy đủ người gửi, người nhận và vị trí khởi tạo.",
      );
      return;
    }

    setCreateLoading(true);
    setFeedback(null);
    try {
      if (mode === "mock") {
        const trackingCode = generateTrackingCode();
        const now = new Date().toISOString();
        const initialEvent = {
          id: `evt-${Date.now()}`,
          trackingCode,
          status: "Created",
          previousStatus: null,
          location: newLocation.trim(),
          note: "Khởi tạo bưu gửi mới",
          timestamp: now,
        };
        const newShipment = {
          trackingCode,
          sender: newSender.trim(),
          receiver: newReceiver.trim(),
          location: newLocation.trim(),
          status: "Created",
          timestamp: now,
          events: [initialEvent],
        };

        setMockDb((prev) => ({ ...prev, [trackingCode]: newShipment }));
        setSearchCode(trackingCode);
        setEvtCode(trackingCode);
        setActiveShipment(newShipment);
        setActiveHistory(newShipment.events);

        pushLiveEvent({
          trackingCode,
          fromStatus: null,
          toStatus: "Created",
          location: newShipment.location,
          note: "Khởi tạo bưu gửi mới",
          timestamp: now,
        });

        showFeedback(
          "success",
          "Tạo bưu gửi thành công (POST /shipments)",
          `Đã sinh mã theo dõi ${trackingCode} với trạng thái Created.`,
        );
      } else {
        const res = await fetch(`${DEFAULT_API_BASE}/shipments`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.token}`,
          },
          body: JSON.stringify({
            sender: newSender.trim(),
            receiver: newReceiver.trim(),
            location: newLocation.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.message || `HTTP ${res.status}: Không thể tạo bưu gửi.`,
          );
        }
        const createdCode = data.trackingCode || data.TrackingCode;
        setSearchCode(createdCode);
        setEvtCode(createdCode);
        showFeedback(
          "success",
          "Tạo bưu gửi thành công",
          `Mã theo dõi mới: ${createdCode}`,
        );
        await handleSearch(null, createdCode);
      }
    } catch (err) {
      showFeedback("error", "Lỗi tạo đơn", err.message);
    } finally {
      setCreateLoading(false);
    }
  }

  async function handleAddEvent(e) {
    e.preventDefault();
    const code = evtCode.trim();
    if (!code || !evtLocation.trim()) {
      showFeedback(
        "error",
        "Thiếu thông tin",
        "Vui lòng nhập mã bưu gửi và vị trí cập nhật.",
      );
      return;
    }

    setEvtLoading(true);
    setFeedback(null);
    try {
      if (mode === "mock") {
        const target = mockDb[code] || mockDb[code.toUpperCase()];
        if (!target) {
          showFeedback(
            "error",
            "404 Not Found",
            `Không tìm thấy bưu gửi "${code}" để cập nhật sự kiện.`,
          );
          return;
        }

        if (target.status === "Delivered") {
          showFeedback(
            "error",
            "400 Bad Request — Chuyển trạng thái bị chặn",
            `Đơn hàng ${code} đã ở trạng thái kết thúc (Delivered). Không thể chuyển sang ${evtStatus}!`,
          );
          return;
        }

        const now = new Date().toISOString();
        const prevStatus = target.status;
        const newEvent = {
          id: `evt-${Date.now()}`,
          trackingCode: target.trackingCode,
          status: evtStatus,
          previousStatus: prevStatus,
          location: evtLocation.trim(),
          note: evtNote.trim() || `Chuyển trạng thái sang ${evtStatus}`,
          timestamp: now,
        };

        const updatedShipment = {
          ...target,
          status: evtStatus,
          location: evtLocation.trim(),
          timestamp: now,
          events: [...(target.events || []), newEvent],
        };

        setMockDb((prev) => ({
          ...prev,
          [target.trackingCode]: updatedShipment,
        }));
        setSearchCode(target.trackingCode);
        setActiveShipment(updatedShipment);
        setActiveHistory(updatedShipment.events);

        pushLiveEvent({
          trackingCode: target.trackingCode,
          fromStatus: prevStatus,
          toStatus: evtStatus,
          location: newEvent.location,
          note: newEvent.note,
          timestamp: now,
        });

        showFeedback(
          "success",
          "Cập nhật trạng thái thành công",
          `${target.trackingCode}: ${prevStatus} → ${evtStatus}`,
        );
      } else {
        const res = await fetch(
          `${DEFAULT_API_BASE}/shipments/${encodeURIComponent(code)}/events`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.token}`,
            },
            body: JSON.stringify({
              status: evtStatus,
              location: evtLocation.trim(),
              note: evtNote.trim(),
            }),
          },
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.message ||
              data.error ||
              `HTTP ${res.status}: Yêu cầu chuyển trạng thái bị từ chối.`,
          );
        }
        showFeedback(
          "success",
          "Cập nhật trạng thái thành công",
          `${code} đã chuyển sang ${evtStatus}.`,
        );
        await handleSearch(null, code);
      }
    } catch (err) {
      showFeedback("error", "400 Bad Request / Lỗi cập nhật", err.message);
    } finally {
      setEvtLoading(false);
    }
  }

  function handleCopyCode() {
    if (!activeShipment?.trackingCode) return;
    navigator.clipboard?.writeText(activeShipment.trackingCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  if (!session) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col justify-center items-center p-4 text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900/90 p-6 sm:p-8 shadow-2xl">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-lg shadow-indigo-600/30">
              <Package className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">
                Parcel Tracking System
              </h1>
              <p className="text-xs text-slate-400">
                Hệ thống Theo dõi Bưu gửi · Event-Driven Microservices
              </p>
            </div>
          </div>

          <div className="mb-5 flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/70 p-2">
            <span className="pl-2 text-xs font-medium text-slate-400">
              Chế độ kết nối
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setMode("mock")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === "mock"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Mock Demo
              </button>
              <button
                type="button"
                onClick={() => setMode("live")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  mode === "live"
                    ? "bg-emerald-600 text-white"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                Live API
              </button>
            </div>
          </div>

          {mode === "live" && (
            <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">
              Kết nối trực tiếp tới <strong>{DEFAULT_API_BASE}</strong> &amp;
              WebSocket <strong>{DEFAULT_WS_BASE}</strong>.
            </div>
          )}

          <div className="mb-5 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => quickFillDemo("Operator")}
              className="flex items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/10 px-3 py-2.5 text-xs font-semibold text-indigo-300 transition hover:bg-indigo-500/20"
            >
              <ShieldCheck className="h-4 w-4" />
              Demo Operator
            </button>
            <button
              type="button"
              onClick={() => quickFillDemo("Customer")}
              className="flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-2.5 text-xs font-semibold text-slate-200 transition hover:bg-slate-700"
            >
              <User className="h-4 w-4" />
              Demo Customer
            </button>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Tên đăng nhập
              </label>
              <input
                type="text"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder="operator hoặc customer"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-300">
                Mật khẩu
              </label>
              <input
                type="password"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="123456"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
            </div>

            {authError && (
              <div className="flex items-start gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-60"
            >
              {authLoading ? "Đang đăng nhập..." : "Đăng nhập vào hệ thống"}
            </button>
          </form>

          <p className="mt-5 text-center text-[11px] text-slate-500">
            POST /auth/login · Phân quyền RBAC (Operator / Customer)
          </p>
        </div>
      </div>
    );
  }

  const isOperator = session.role === "Operator";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
              <Package className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900 sm:text-lg">
                Parcel Tracking System
              </h1>
              <p className="text-xs text-slate-500">
                Hệ thống Theo dõi Bưu gửi
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setMode((m) => (m === "mock" ? "live" : "mock"))}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                mode === "mock"
                  ? "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100"
                  : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
              }`}
              title="Chuyển đổi giữa chế độ Mock Demo và Live API"
            >
              {mode === "mock" ? (
                <>
                  <Radio className="h-3.5 w-3.5" /> Mock Mode
                </>
              ) : (
                <>
                  <Wifi className="h-3.5 w-3.5" /> Live API (5066)
                </>
              )}
            </button>

            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                isOperator
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-slate-200 bg-slate-100 text-slate-700"
              }`}
            >
              {isOperator ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <User className="h-3.5 w-3.5" />
              )}
              {session.username} ({session.role})
            </span>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              <LogOut className="h-3.5 w-3.5" />
              Đăng xuất
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {feedback && (
          <div
            className={`mb-5 flex items-start justify-between gap-3 rounded-xl border p-4 shadow-sm ${
              feedback.type === "success"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-rose-200 bg-rose-50 text-rose-900"
            }`}
          >
            <div className="flex items-start gap-2.5">
              {feedback.type === "success" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
              )}
              <div>
                <p className="text-sm font-semibold">{feedback.title}</p>
                <p className="text-xs opacity-90">{feedback.message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFeedback(null)}
              className="text-xs font-semibold opacity-60 hover:opacity-100"
            >
              Đóng
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* CỘT TRÁI */}
          <div className="space-y-6 lg:col-span-8">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Tra cứu hành trình bưu gửi
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  GET /shipments/{"{trackingCode}"}
                </span>
              </div>
              <form
                onSubmit={handleSearch}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={searchCode}
                    onChange={(e) => setSearchCode(e.target.value)}
                    placeholder="Nhập mã bưu gửi (vd: TRK-20261217-8492A1)"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 py-2.5 pl-9 pr-3 font-mono text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={searchLoading}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:opacity-60"
                >
                  {searchLoading ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Search className="h-4 w-4" />
                  )}
                  Tra cứu
                </button>
              </form>

              {mode === "mock" && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>Mã mẫu:</span>
                  {Object.keys(mockDb).map((code) => (
                    <button
                      key={code}
                      type="button"
                      onClick={() => {
                        setSearchCode(code);
                        handleSearch(null, code);
                      }}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700 hover:bg-slate-100"
                    >
                      {code}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* Thẻ thông tin bưu gửi */}
            {activeShipment && (
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Mã theo dõi
                    </p>
                    <div className="mt-1 flex items-center gap-2">
                      <span className="font-mono text-lg font-bold text-slate-900">
                        {activeShipment.trackingCode}
                      </span>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                        title="Sao chép mã"
                      >
                        {copiedCode ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                  <StatusBadge status={activeShipment.status} />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <p className="text-xs text-slate-500">Người gửi</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {activeShipment.sender}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <p className="text-xs text-slate-500">Người nhận</p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {activeShipment.receiver}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 text-indigo-500" /> Vị trí
                      hiện tại
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {activeShipment.location}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                    <p className="flex items-center gap-1.5 text-xs text-slate-500">
                      <Clock className="h-3.5 w-3.5 text-indigo-500" /> Cập nhật
                      lần cuối
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-900">
                      {formatDateTime(activeShipment.timestamp)}
                    </p>
                  </div>
                </div>
              </section>
            )}

            {/* Lịch sử hành trình */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">
                  Lịch sử hành trình ({activeHistory.length} sự kiện)
                </h2>
                <span className="font-mono text-[11px] text-slate-400">
                  GET /shipments/{"{trackingCode}"}/history
                </span>
              </div>

              {activeHistory.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Chưa có sự kiện nào được ghi nhận.
                </p>
              ) : (
                <ol className="relative ml-3 space-y-5 border-l-2 border-slate-200 pl-6">
                  {activeHistory.map((ev, idx) => {
                    const cfg =
                      STATUS_CONFIG[ev.status] || STATUS_CONFIG.Created;
                    const isLatest = idx === activeHistory.length - 1;
                    return (
                      <li key={ev.id ?? idx} className="relative">
                        <span
                          className={`absolute -left-[31px] top-1 h-3.5 w-3.5 rounded-full ring-4 ${cfg.dotClass} ${
                            isLatest ? "scale-110" : ""
                          }`}
                        />
                        <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <StatusBadge status={ev.status} />
                            <span className="text-xs text-slate-500">
                              {formatDateTime(ev.timestamp)}
                            </span>
                          </div>
                          <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {ev.location}
                          </p>
                          {ev.note && (
                            <p className="mt-1 text-xs text-slate-600">
                              {ev.note}
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          </div>

          {/* CỘT PHẢI: Nghiệp vụ Operator & Real-time Feed */}
          <div className="space-y-6 lg:col-span-4">
            {isOperator && (
              <>
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Plus className="h-4 w-4 text-indigo-600" /> Tạo bưu gửi
                      mới
                    </h2>
                    <span className="font-mono text-[11px] text-slate-400">
                      POST /shipments
                    </span>
                  </div>

                  <form onSubmit={handleCreateShipment} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Người gửi (sender)
                      </label>
                      <input
                        type="text"
                        value={newSender}
                        onChange={(e) => setNewSender(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Người nhận (receiver)
                      </label>
                      <input
                        type="text"
                        value={newReceiver}
                        onChange={(e) => setNewReceiver(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Vị trí khởi tạo (location)
                      </label>
                      <input
                        type="text"
                        value={newLocation}
                        onChange={(e) => setNewLocation(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={createLoading}
                      className="w-full rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:opacity-60"
                    >
                      {createLoading ? "Đang tạo..." : "Tạo bưu gửi (Created)"}
                    </button>
                  </form>
                </section>

                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-sm font-bold text-slate-900">
                      Cập nhật trạng thái
                    </h2>
                    <span className="font-mono text-[11px] text-slate-400">
                      POST .../events
                    </span>
                  </div>

                  <form onSubmit={handleAddEvent} className="space-y-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Mã bưu gửi
                      </label>
                      <input
                        type="text"
                        value={evtCode}
                        onChange={(e) => setEvtCode(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Trạng thái mới
                      </label>
                      <select
                        value={evtStatus}
                        onChange={(e) => setEvtStatus(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      >
                        {ALL_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st} — {STATUS_CONFIG[st]?.viLabel}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Vị trí mới (location)
                      </label>
                      <input
                        type="text"
                        value={evtLocation}
                        onChange={(e) => setEvtLocation(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        Ghi chú (note)
                      </label>
                      <input
                        type="text"
                        value={evtNote}
                        onChange={(e) => setEvtNote(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={evtLoading}
                      className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-60"
                    >
                      {evtLoading ? "Đang cập nhật..." : "Cập nhật sự kiện"}
                    </button>
                  </form>
                </section>
              </>
            )}

            {/* Sự kiện Real-time */}
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                  <Bell className="h-4 w-4 text-indigo-600" /> Sự kiện Real-time
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    wsConnected
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-slate-100 text-slate-500"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      wsConnected ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  />
                  {mode === "mock"
                    ? "Mock Feed"
                    : wsConnected
                      ? "WS Live"
                      : "WS Offline"}
                </span>
              </div>

              <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
                {liveFeed.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setSearchCode(item.trackingCode);
                          handleSearch(null, item.trackingCode);
                        }}
                        className="font-mono font-semibold text-indigo-600 hover:underline"
                      >
                        {item.trackingCode}
                      </button>
                      <span className="text-[11px] text-slate-400">
                        {formatDateTime(item.timestamp)}
                      </span>
                    </div>
                    <p className="mt-1 font-medium text-slate-800">
                      {item.fromStatus ? `${item.fromStatus} → ` : ""}
                      {item.toStatus}
                    </p>
                    {item.location && (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.location}
                      </p>
                    )}
                    {item.note && (
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {item.note}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
