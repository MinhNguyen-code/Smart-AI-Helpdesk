import {createContext,useCallback,useContext,useMemo,useRef,useState} from 'react';
const ToolboxSessionContext=createContext(null);
const newDiagnosticDraft=()=>({category:'NETWORK',symptoms:'',answers:[],outcome:'NOT_TRIED',include:false,run_id:null,context:{},action_results:{}});
function attemptId(attempts,key){if(!attempts.has(key)){if(attempts.size>=30)attempts.delete(attempts.keys().next().value);attempts.set(key,crypto.randomUUID());}return attempts.get(key);}

export function ToolboxSessionProvider({children}) {
  const [rows,setRows]=useState([]),[notes,setNotes]=useState('');
  const [draftReport,setDraftReport]=useState('');
  const [draftDiagnosticId,setDraftDiagnosticId]=useState(null);
  const [diagnosticDraft,setDiagnosticDraft]=useState(newDiagnosticDraft);
  const [catalogDraft,setCatalogDraft]=useState(null);
  const [serviceDraft,setServiceDraft]=useState(null);
  const [appointmentDraft,setAppointmentDraft]=useState(null);
  const [assetDraft,setAssetDraft]=useState(null),[assetMaintenanceDraft,setAssetMaintenanceDraft]=useState(null),[assetAllocationDraft,setAssetAllocationDraft]=useState(null),[assetShareDraft,setAssetShareDraft]=useState(null);
  const [incidentDraft,setIncidentDraft]=useState(null),[incidentPublicDraft,setIncidentPublicDraft]=useState(null);
  const [guideProgress,setGuideProgress]=useState({});
  const stageTicketReport=useCallback((report,diagnosticId=null)=>{setDraftReport(report);setDraftDiagnosticId(diagnosticId);},[]);
  const attempts=useRef(new Map());const getReportAttemptId=useCallback(key=>attemptId(attempts.current,key),[]);
  const value=useMemo(()=>({rows,setRows,notes,setNotes,draftReport,draftDiagnosticId,diagnosticDraft,setDiagnosticDraft,catalogDraft,setCatalogDraft,serviceDraft,setServiceDraft,appointmentDraft,setAppointmentDraft,assetDraft,setAssetDraft,assetMaintenanceDraft,setAssetMaintenanceDraft,assetAllocationDraft,setAssetAllocationDraft,assetShareDraft,setAssetShareDraft,incidentDraft,setIncidentDraft,incidentPublicDraft,setIncidentPublicDraft,guideProgress,setGuideProgress,setDraftReport:stageTicketReport,getReportAttemptId}),[rows,notes,draftReport,draftDiagnosticId,diagnosticDraft,catalogDraft,serviceDraft,appointmentDraft,assetDraft,assetMaintenanceDraft,assetAllocationDraft,assetShareDraft,incidentDraft,incidentPublicDraft,guideProgress,stageTicketReport,getReportAttemptId]);
  return <ToolboxSessionContext.Provider value={value}>{children}</ToolboxSessionContext.Provider>;
}

export function useToolboxSession() {
  const context=useContext(ToolboxSessionContext);
  // Local fallback keeps standalone tool rendering isolated (tests/embeds).
  const [rows,setRows]=useState([]),[notes,setNotes]=useState('');
  const [draftReport,setDraftReport]=useState('');
  const [draftDiagnosticId,setDraftDiagnosticId]=useState(null);
  const [diagnosticDraft,setDiagnosticDraft]=useState(newDiagnosticDraft);
  const [catalogDraft,setCatalogDraft]=useState(null);
  const [serviceDraft,setServiceDraft]=useState(null);
  const [appointmentDraft,setAppointmentDraft]=useState(null);
  const [assetDraft,setAssetDraft]=useState(null),[assetMaintenanceDraft,setAssetMaintenanceDraft]=useState(null),[assetAllocationDraft,setAssetAllocationDraft]=useState(null),[assetShareDraft,setAssetShareDraft]=useState(null);
  const [incidentDraft,setIncidentDraft]=useState(null),[incidentPublicDraft,setIncidentPublicDraft]=useState(null);
  const [guideProgress,setGuideProgress]=useState({});
  const attempts=useRef(new Map());
  return context||{rows,setRows,notes,setNotes,draftReport,draftDiagnosticId,diagnosticDraft,setDiagnosticDraft,catalogDraft,setCatalogDraft,serviceDraft,setServiceDraft,appointmentDraft,setAppointmentDraft,assetDraft,setAssetDraft,assetMaintenanceDraft,setAssetMaintenanceDraft,assetAllocationDraft,setAssetAllocationDraft,assetShareDraft,setAssetShareDraft,incidentDraft,setIncidentDraft,incidentPublicDraft,setIncidentPublicDraft,guideProgress,setGuideProgress,setDraftReport:(report,id=null)=>{setDraftReport(report);setDraftDiagnosticId(id);},getReportAttemptId:key=>attemptId(attempts.current,key)};
}
