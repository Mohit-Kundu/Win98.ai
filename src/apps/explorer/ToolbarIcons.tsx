/** Toolbar icons from the Windows 98 set (windowsicons.alexmeub.com), stored in public/icons. */
const img = (src: string) => () => (
  <img src={src} width={16} height={16} alt="" aria-hidden="true" draggable={false} style={{ imageRendering: 'pixelated' }} />
);
export const NewFolderIcon = img('/icons/folder.png');
export const UploadIcon = img('/icons/upload.png');
export const OrganizeIcon = img('/icons/organize.png');
export const FilterIcon = img('/icons/filter.png');
