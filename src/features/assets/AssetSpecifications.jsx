import {specLabels} from './assetModel';
export default function AssetSpecifications({value={}}){
  const entries=Object.entries(specLabels).filter(([key])=>value[key]);
  return entries.length?<dl className="asset-specs">{entries.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{value[key]}</dd></div>)}</dl>:<p>Chưa ghi cấu hình. Không có dữ liệu quét tự động được suy đoán.</p>;
}
