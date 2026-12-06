import { useRef, useState } from 'react';
import './AvatarPicker.css';
const MAX_DATA_URL_LENGTH = 80000;
export default function AvatarPicker({ value = '', onChange, label = 'Profile picture' }) {
  const inputRef = useRef(null);
  const [error, setError] = useState('');
  function selectImage(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) { setError('Choose an image file.'); return; }
    if (file.size > 8 * 1024 * 1024) { setError('Choose an image smaller than 8 MB.'); return; }
    const objectUrl = URL.createObjectURL(file); const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const size=192, canvas=document.createElement('canvas'); canvas.width=size; canvas.height=size;
      const context=canvas.getContext('2d'), cropSize=Math.min(image.naturalWidth,image.naturalHeight);
      const sx=(image.naturalWidth-cropSize)/2, sy=(image.naturalHeight-cropSize)/2;
      context.drawImage(image,sx,sy,cropSize,cropSize,0,0,size,size);
      let dataUrl=canvas.toDataURL('image/jpeg',0.75);
      if(dataUrl.length>MAX_DATA_URL_LENGTH)dataUrl=canvas.toDataURL('image/jpeg',0.55);
      if(dataUrl.length>MAX_DATA_URL_LENGTH){setError('This photo could not be compressed enough. Choose another image.');return}
      onChange(dataUrl);
    };
    image.onerror=()=>{URL.revokeObjectURL(objectUrl);setError('Could not open that image. Try another file.')};
    image.src=objectUrl;
  }
  return <div className="avatar-picker"><span className="avatar-picker-label">{label}</span>
    <div className="avatar-picker-row">
      {value?<img className="avatar-picker-preview" src={value} alt="Profile preview"/>:<div className="avatar-picker-placeholder" aria-label="No profile picture">👤</div>}
      <div className="avatar-picker-actions">
        <button type="button" className="avatar-picker-button" onClick={()=>inputRef.current?.click()}>{value?'Choose another photo':'Choose a photo'}</button>
        {value&&<button type="button" className="avatar-picker-remove" onClick={()=>{onChange('');setError('')}}>Remove photo</button>}
        <input ref={inputRef} type="file" accept="image/*" onChange={selectImage} hidden/>
        <small>Images are cropped square and saved with your SkillLive profile.</small>
      </div>
    </div>
    {error&&<p className="avatar-picker-error" role="alert">{error}</p>}
  </div>;
}