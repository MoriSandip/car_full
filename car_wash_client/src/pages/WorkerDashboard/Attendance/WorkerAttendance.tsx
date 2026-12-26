import { useEffect, useRef, useState } from "react";
import { Camera, Clock3, LogIn, LogOut, RefreshCw } from "lucide-react";
import {
  useGetMyAttendanceQuery,
  useGetMyShiftQuery,
  usePunchAttendanceMutation,
} from "@/redux/features/worker/workerApi";
import ImagePreview from "@/components/ImagePreview";
import { MAX_IMAGE_UPLOAD_DATA_URL_LENGTH } from "@/utils/imageLimits";

const formatTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const getCurrentLocation = () =>
  new Promise<{ latitude: number; longitude: number }>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("This browser does not support GPS attendance."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { coords } = position;
        if (
          !Number.isFinite(position.timestamp) ||
          Date.now() - position.timestamp > 30_000
        ) {
          reject(new Error("GPS returned a stale location. Retry to get a current fix."));
          return;
        }
        if (!Number.isFinite(coords.accuracy) || coords.accuracy > 100) {
          reject(
            new Error(
              `GPS accuracy is too low (${Math.round(coords.accuracy)} m). Move outdoors and retry.`,
            ),
          );
          return;
        }
        resolve({ latitude: coords.latitude, longitude: coords.longitude });
      },
      (error) =>
        reject(
          new Error(
            error.code === error.PERMISSION_DENIED
              ? "Location permission was denied. Allow location access in your browser settings."
              : error.code === error.TIMEOUT
                ? "GPS location timed out. Move outdoors and try again."
                : "Location is unavailable. Check that GPS/location services are enabled and try again.",
          ),
        ),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
  });

const distanceBetweenCoordinatesMeters = (
  latitudeA: number,
  longitudeA: number,
  latitudeB: number,
  longitudeB: number,
) => {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const deltaLatitude = radians(latitudeB - latitudeA);
  const deltaLongitude = radians(longitudeB - longitudeA);
  const haversine =
    Math.sin(deltaLatitude / 2) ** 2 +
    Math.cos(radians(latitudeA)) *
      Math.cos(radians(latitudeB)) *
      Math.sin(deltaLongitude / 2) ** 2;
  return 6_371_000 * 2 * Math.asin(Math.sqrt(haversine));
};

const WorkerAttendance = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [selfie, setSelfie] = useState("");
  const [error, setError] = useState("");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [startingCamera, setStartingCamera] = useState(false);
  const [locationDistance, setLocationDistance] = useState<number | null>(null);
  const [verifyingLocation, setVerifyingLocation] = useState(false);
  const { data: attendance, isLoading, isError, refetch, isFetching } =
    useGetMyAttendanceQuery();
  const {
    data: shift,
    isLoading: isShiftLoading,
    isError: isShiftError,
    refetch: refetchShift,
  } = useGetMyShiftQuery();
  const [punch, mutation] = usePunchAttendanceMutation();
  const isPunchedIn = Boolean(attendance);
  const isPunchedOut = Boolean(attendance?.punchOutAt);
  const assignedSociety =
    shift?.societyId && typeof shift.societyId === "object"
      ? shift.societyId
      : null;
  const attendanceRadius = shift?.attendanceRadiusMeters ?? 500;

  useEffect(() => {
    if (cameraOpen && cameraStream && videoRef.current) {
      videoRef.current.srcObject = cameraStream;
      void videoRef.current.play().catch(() => {
        setError("Could not start the camera preview. Please retry.");
      });
    }
  }, [cameraOpen, cameraStream]);

  useEffect(
    () => () => {
      cameraStream?.getTracks().forEach((track) => track.stop());
    },
    [cameraStream],
  );

  const closeCamera = () => {
    cameraStream?.getTracks().forEach((track) => track.stop());
    setCameraStream(null);
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setError("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Camera capture is not available in this browser. Use HTTPS and allow camera access.");
      return;
    }
    setStartingCamera(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user" },
      });
      setCameraStream(stream);
      setCameraOpen(true);
    } catch (cause) {
      const name = cause instanceof DOMException ? cause.name : "";
      setError(
        name === "NotAllowedError" || name === "SecurityError"
          ? "Camera permission was denied. Allow camera access in your browser settings to take an attendance photo."
          : name === "NotFoundError" || name === "NotReadableError"
            ? "No usable camera is available. Connect or enable a camera and retry."
            : "Could not open the camera. Check camera permissions and try again.",
      );
    } finally {
      setStartingCamera(false);
    }
  };

  const captureSelfie = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setError("Camera preview is not ready yet. Please wait and retry.");
      return;
    }
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      setError("Could not capture the camera photo.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const captured = canvas.toDataURL("image/jpeg", 0.75);
    if (captured.length > MAX_IMAGE_UPLOAD_DATA_URL_LENGTH) {
      setError("Selfie is too large. Please take another photo.");
      return;
    }
    setSelfie(captured);
    setError("");
    closeCamera();
  };

  const verifyLocation = async () => {
    setError("");
    setLocationDistance(null);
    setVerifyingLocation(true);
    try {
      const current = await getCurrentLocation();
      const latitude = assignedSociety?.latitude;
      const longitude = assignedSociety?.longitude;
      if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        throw new Error(
          "The scheduled Society has no registered GPS location. Contact your administrator.",
        );
      }
      const distance = distanceBetweenCoordinatesMeters(
        current.latitude,
        current.longitude,
        latitude,
        longitude,
      );
      setLocationDistance(distance);
      if (distance > attendanceRadius) {
        setError(
          `You are ${Math.round(distance)} m from the assigned Society. Attendance is allowed within ${attendanceRadius} m.`,
        );
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not verify your location.");
    } finally {
      setVerifyingLocation(false);
    }
  };

  const submitPunch = async () => {
    if (!selfie) {
      setError("Take a selfie before punching in or out.");
      return;
    }
    setError("");
    try {
      let location: { latitude?: number; longitude?: number } = {};
      const current = await getCurrentLocation();
      const latitude = assignedSociety?.latitude;
      const longitude = assignedSociety?.longitude;
      if (
        typeof latitude !== "number" ||
        typeof longitude !== "number" ||
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude)
      ) {
        throw new Error(
          "The scheduled Society has no registered GPS location. Contact your administrator.",
        );
      }
      const distance = distanceBetweenCoordinatesMeters(
        current.latitude,
        current.longitude,
        latitude,
        longitude,
      );
      setLocationDistance(distance);
      if (distance > attendanceRadius) {
        throw new Error(
          `You are ${Math.round(distance)} m from the assigned Society. Attendance is allowed within ${attendanceRadius} m.`,
        );
      }
      location = current;
      await punch({
        action: isPunchedIn ? "out" : "in",
        selfie,
        ...location,
      }).unwrap();
      setSelfie("");
      await refetch();
    } catch (cause) {
      const response = cause as { data?: { message?: string }; message?: string };
      setError(response.data?.message || response.message || "Attendance could not be saved.");
    }
  };

  return (
    <div className="space-y-6 px-4 py-4 sm:px-6 lg:px-14">
      <header>
        <h1 className="text-2xl font-bold text-slate-900">My Attendance</h1>
        <p className="mt-1 text-sm text-slate-500">
          Take a selfie to record today&apos;s punch in and punch out.
          Location is checked against your scheduled worksite.
        </p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Today&apos;s shift</h2>
            <p className="mt-1 text-sm text-slate-500">
              {new Date().toLocaleDateString("en-IN", {
                weekday: "long",
                day: "2-digit",
                month: "long",
                year: "numeric",
              })}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void Promise.all([refetch(), refetchShift()]);
            }}
            disabled={isFetching}
            className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50 disabled:opacity-50"
            aria-label="Refresh attendance"
          >
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </button>
        </div>

        {isLoading ? (
          <p className="mt-6 text-sm text-slate-500">Loading attendance…</p>
        ) : isError ? (
          <div className="mt-6 rounded-lg bg-red-50 p-4 text-sm text-red-700">
            Could not load attendance. Refresh and try again.
          </div>
        ) : (
          <>
            <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm">
              {isShiftLoading ? (
                <p className="text-slate-500">Loading scheduled shift…</p>
              ) : isShiftError ? (
                <p role="alert" className="text-red-700">
                  Could not load today&apos;s shift. Refresh and retry.
                </p>
              ) : shift ? (
                <>
                  <p className="font-semibold text-slate-900">
                    {shift.startTime}–{shift.endTime}
                  </p>
                  <p className="text-slate-600">
                    {typeof shift.societyId === "object"
                      ? shift.societyId.name
                      : "Scheduled society"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Punch in and out from within {attendanceRadius} metres of this worksite.
                  </p>
                  {shift ? (
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      <p role="status" className="text-xs text-slate-500">
                        {locationDistance === null
                          ? "Verify your current GPS location before punching."
                          : `Current distance: ${Math.round(locationDistance)} m · Allowed: ${attendanceRadius} m`}
                      </p>
                      <button
                        type="button"
                        onClick={() => void verifyLocation()}
                        disabled={verifyingLocation || mutation.isLoading}
                        className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white disabled:opacity-50"
                      >
                        {verifyingLocation ? "Verifying location…" : "Verify location"}
                      </button>
                    </div>
                  ) : null}
                </>
              ) : (
                <p role="status" className="text-amber-800">
                  No shift is scheduled for today. Contact your administrator.
                </p>
              )}
            </div>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-4">
                <p className="text-sm text-slate-500">Punch in</p>
                <p className="mt-2 flex items-center gap-2 font-semibold text-slate-900">
                  <LogIn className="h-4 w-4 text-emerald-600" />
                  {formatTime(attendance?.punchInAt)}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 p-4">
                <p className="text-sm text-slate-500">Punch out</p>
                <p className="mt-2 flex items-center gap-2 font-semibold text-slate-900">
                  <LogOut className="h-4 w-4 text-primary" />
                  {formatTime(attendance?.punchOutAt)}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-lg border border-dashed border-slate-300 p-4">
              {selfie ? (
                <div className="flex flex-col items-center gap-3">
                  <ImagePreview
                    src={selfie}
                    alt="Selfie for attendance"
                    className="h-48 w-48 rounded-lg object-cover"
                  />
                  <button
                    type="button"
                    className="text-sm font-medium text-primary hover:text-primary/80"
                    onClick={() => void openCamera()}
                  >
                    Retake photo
                  </button>
                  <button
                    type="button"
                    className="text-sm font-medium text-red-700 hover:text-red-800"
                    onClick={() => {
                      setSelfie("");
                      setError("");
                    }}
                  >
                    Remove selfie
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void openCamera()}
                  className="flex min-h-32 w-full flex-col items-center justify-center gap-2 rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  <Camera className="h-7 w-7 text-primary" />
                  <span className="font-medium">
                    {startingCamera ? "Opening camera…" : "Capture photo"}
                  </span>
                  <span className="text-xs text-slate-500">Required for every punch</span>
                </button>
              )}
            </div>

            {cameraOpen ? (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Capture attendance photo"
                className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4"
              >
                <div className="w-full max-w-lg rounded-xl bg-white p-4 shadow-xl">
                  <h3 className="mb-3 text-lg font-semibold text-slate-900">
                    Capture attendance photo
                  </h3>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="aspect-[3/4] max-h-[65vh] w-full rounded-lg bg-slate-950 object-cover"
                  />
                  <div className="mt-4 flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={closeCamera}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={captureSelfie}
                      className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-white"
                    >
                      Capture
                    </button>
                  </div>
                </div>
              </div>
            ) : null}

            {error ? (
              <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                {error}
              </p>
            ) : null}
            {isPunchedOut ? (
              <p className="mt-5 flex items-center gap-2 rounded-lg bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
                <Clock3 className="h-4 w-4" />
                Attendance complete for today.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void submitPunch()}
                disabled={
                  mutation.isLoading ||
                  locationDistance === null ||
                  locationDistance > attendanceRadius ||
                  isLoading ||
                  isError ||
                  isShiftLoading ||
                  isShiftError ||
                  !shift
                }
                className={`mt-5 w-full rounded-lg px-4 py-3 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 ${
                  isPunchedIn ? "bg-orange-600 hover:bg-orange-700" : "bg-primary hover:bg-primary/90"
                }`}
              >
                {mutation.isLoading
                  ? "Saving attendance…"
                  : isPunchedIn
                    ? "Punch out"
                    : "Punch in"}
              </button>
            )}
          </>
        )}
      </section>

    </div>
  );
};

export default WorkerAttendance;
