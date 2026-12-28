import React from "react";
import { styled } from "@mui/material/styles";
import { Alert, Avatar, Box, Button, Typography } from "@mui/material";
import { User } from "../models";
import { httpClient } from "../utils/asyncUtils";
import { backendPort } from "../utils/portUtils";

export const AVATAR_TYPES = ["image/png", "image/jpeg", "image/webp"];
export const AVATAR_MAX_BYTES = 1024 * 1024; // 1 MB
export const AVATAR_TYPE_ERROR = "Choose a PNG, JPEG or WebP image.";
export const AVATAR_SIZE_ERROR = "Choose an image smaller than 1 MB.";

const DropZone = styled(Box)(({ theme }) => ({
  display: "flex",
  alignItems: "center",
  gap: theme.spacing(2),
  padding: theme.spacing(2),
  marginBottom: theme.spacing(2),
  border: `2px dashed ${theme.palette.divider}`,
  borderRadius: theme.shape.borderRadius,
  "&.dragging": {
    borderColor: theme.palette.primary.main,
    backgroundColor: theme.palette.action.hover,
  },
}));

export interface UserAvatarUploadProps {
  userProfile: User;
  onSaved: Function;
}

const UserAvatarUpload: React.FC<UserAvatarUploadProps> = ({ userProfile, onSaved }) => {
  const [file, setFile] = React.useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState<string | undefined>();
  const [error, setError] = React.useState<string | undefined>();
  const [saved, setSaved] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const chooseFile = (chosen?: File | null) => {
    setSaved(false);
    setFile(null);
    setPreviewUrl(undefined);

    if (!chosen) return;
    if (!AVATAR_TYPES.includes(chosen.type)) return setError(AVATAR_TYPE_ERROR);
    if (chosen.size > AVATAR_MAX_BYTES) return setError(AVATAR_SIZE_ERROR);

    setError(undefined);
    setFile(chosen);
    setPreviewUrl(URL.createObjectURL(chosen));
  };

  const saveFile = async () => {
    if (!file) return;
    setSaving(true);
    try {
      await httpClient.post(
        `http://localhost:${backendPort}/users/${userProfile.id}/avatar`,
        file,
        { headers: { "Content-Type": file.type } }
      );
      setFile(null);
      setPreviewUrl(undefined);
      setSaved(true);
      onSaved();
    } catch (err: any) {
      setError(err?.response?.data?.error || "Your photo could not be saved. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box component="section" aria-labelledby="user-settings-avatar-heading">
      <Typography id="user-settings-avatar-heading" component="h3" variant="subtitle1">
        Profile photo
      </Typography>
      <DropZone
        data-test="user-settings-avatar-dropzone"
        className={dragging ? "dragging" : undefined}
        onDragOver={(event: React.DragEvent) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event: React.DragEvent) => {
          event.preventDefault();
          setDragging(false);
          chooseFile(event.dataTransfer.files[0]);
        }}
      >
        <Avatar
          data-test="user-settings-avatar-preview"
          src={previewUrl || userProfile.avatar}
          alt={previewUrl ? "Preview of your new profile photo" : "Your current profile photo"}
          sx={{ width: 64, height: 64 }}
        />
        <Box>
          <Typography variant="body2" id="user-settings-avatar-hint">
            Drag a photo here, or choose one. PNG, JPEG or WebP, up to 1 MB.
          </Typography>
          {/* A real button opens the hidden native input, so keyboards and screen readers get one control */}
          <Button
            variant="outlined"
            size="small"
            sx={{ marginTop: 1, marginRight: 1 }}
            aria-describedby="user-settings-avatar-hint"
            data-test="user-settings-avatar-choose"
            onClick={() => inputRef.current?.click()}
          >
            Choose photo
          </Button>
          <input
            ref={inputRef}
            hidden
            type="file"
            accept={AVATAR_TYPES.join(",")}
            data-test="user-settings-avatar-input"
            onChange={(event) => {
              chooseFile(event.target.files?.[0]);
              // let people choose the same file again after an error
              event.target.value = "";
            }}
          />
          <Button
            variant="contained"
            color="primary"
            size="small"
            sx={{ marginTop: 1 }}
            data-test="user-settings-avatar-save"
            disabled={!file || saving}
            onClick={saveFile}
          >
            Save photo
          </Button>
        </Box>
      </DropZone>
      {error && (
        <Alert severity="error" data-test="user-settings-avatar-error" sx={{ marginBottom: 2 }}>
          {error}
        </Alert>
      )}
      <Box role="status" aria-live="polite">
        {saved && (
          <Alert severity="success" data-test="user-settings-avatar-saved" sx={{ marginBottom: 2 }}>
            Your profile photo was saved.
          </Alert>
        )}
      </Box>
    </Box>
  );
};

export default UserAvatarUpload;
