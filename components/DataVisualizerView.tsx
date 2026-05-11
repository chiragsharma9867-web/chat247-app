import React, { useState, useCallback, DragEvent, useEffect } from 'react';
import Icon from './Icon';
import ShareModal from './ShareModal';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Brush
} from 'recharts';
import { read, utils } from 'xlsx';
import { AppView, logActivity } from '../types';

interface DataRow {
  [key:string]: string | number;
}

type ChartType = 'bar' | 'line' | 'pie';
const COLORS = ['#8884d8', '#82ca9d', '#ffc658', '#ff8042', '#0088FE', '#00C49F'];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-slate-950/80 backdrop-blur-sm p-3 rounded-lg border border-slate-700 shadow-lg">
        <p className="text-sm text-slate-300 font-bold">{`${label}`}</p>
        {payload.map((pld: any, index: number) => (
          <p key={index} style={{ color: pld.color || '#FFFFFF' }} className="text-sm">
            {`${pld.name}: ${typeof pld.value === 'number' ? pld.value.toLocaleString() : pld.value}`}
          </p>
        ))}
      </div>
    );
  }
  return null;
};

const DataVisualizerView: React.FC = () => {
    const [file, setFile] = useState<File | null>(null);
    const [data, setData] = useState<DataRow[]>([]);
    const [originalData, setOriginalData] = useState<DataRow[]>([]);
    const [headers, setHeaders] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const [chartType, setChartType] = useState<ChartType>('bar');
    const [xAxisKey, setXAxisKey] = useState('');
    const [yAxisKey, setYAxisKey] = useState('');
    const [pieNameKey, setPieNameKey] = useState('');
    const [pieDataKey, setPieDataKey] = useState('');

    const [shareUrl, setShareUrl] = useState<string | null>(null);

    useEffect(() => {
      const params = new URLSearchParams(window.location.search);
      const shareId = params.get('shareId');
      if (shareId && shareId.startsWith('dataviz-')) {
          const savedStateJSON = localStorage.getItem(`chat247-share-${shareId}`);
          if (savedStateJSON) {
              try {
                  const savedState = JSON.parse(savedStateJSON);
                  setData(savedState.data || []);
                  setOriginalData(savedState.originalData || []);
                  setHeaders(savedState.headers || []);
                  setChartType(savedState.chartType || 'bar');
                  setXAxisKey(savedState.xAxisKey || '');
                  setYAxisKey(savedState.yAxisKey || '');
                  setPieNameKey(savedState.pieNameKey || '');
                  setPieDataKey(savedState.pieDataKey || '');
                  if (savedState.fileName) {
                    setFile({ name: savedState.fileName } as File);
                  }
              } catch (e) {
                  console.error("Failed to load shared visualization", e);
                  setError("Could not load the shared visualization. The link may be invalid or expired.");
              }
          }
      }
    }, []);

    const processFile = useCallback((selectedFile: File) => {
        if (!selectedFile) return;

        const isCsv = selectedFile.type === 'text/csv' || selectedFile.name.endsWith('.csv');
        const isExcel = selectedFile.name.endsWith('.xlsx') || selectedFile.name.endsWith('.xls');

        if (!isCsv && !isExcel) {
          setError('Invalid file type. Please upload a CSV or Excel file.');
          return;
        }

        setIsLoading(true);
        setError(null);
        setFile(selectedFile);
        setData([]);
        setOriginalData([]);
        setHeaders([]);
        logActivity(AppView.DATA_VISUALIZER, 'Visualized Data', selectedFile.name);

        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const result = e.target?.result;
            if (!result) throw new Error("Could not read file data.");
            
            const workbook = isCsv 
              ? read(result as string, { type: 'string' }) 
              : read(result as ArrayBuffer, { type: 'array' });
            
            const sheetName = workbook.SheetNames[0];
            if (!sheetName) throw new Error("File contains no sheets.");

            const worksheet = workbook.Sheets[sheetName];
            let parsedData: DataRow[] = utils.sheet_to_json(worksheet, { defval: "" });
            
            if (parsedData.length === 0) throw new Error("File sheet is empty.");
            
            const fileHeaders = Object.keys(parsedData[0] || {});
            if (fileHeaders.length === 0) throw new Error("Could not parse headers from file.");

            // Attempt to convert numeric strings to numbers
            parsedData = parsedData.map(row => {
                const newRow: DataRow = {};
                for (const key in row) {
                    const value = row[key];
                    if (typeof value === 'string' && !isNaN(Number(value)) && value.trim() !== '') {
                        newRow[key] = Number(value);
                    } else {
                        newRow[key] = value;
                    }
                }
                return newRow;
            });
            
            setOriginalData(parsedData);
            setData(parsedData);
            setHeaders(fileHeaders);
            
            // Auto-select initial columns
            setXAxisKey(fileHeaders[0] || '');
            setYAxisKey(fileHeaders[1] || fileHeaders[0] || '');
            setPieNameKey(fileHeaders[0] || '');
            setPieDataKey(fileHeaders[1] || fileHeaders[0] || '');

          } catch (err) {
            const errorMessage = err instanceof Error ? err.message : String(err);
            setError(`Error parsing file: ${errorMessage}`);
            setFile(null);
          } finally {
            setIsLoading(false);
          }
        };
        reader.onerror = () => {
          setError('Failed to read the file.');
          setIsLoading(false);
        }
        if (isCsv) reader.readAsText(selectedFile);
        else if (isExcel) reader.readAsArrayBuffer(selectedFile);
    }, []);

    const handleSaveAndShare = () => {
      if (data.length === 0 || !file) {
        setError("Please upload and process a file before sharing.");
        return;
      }
      const id = `dataviz-${Date.now()}`;
      const stateToSave = {
        data,
        originalData,
        headers,
        chartType,
        xAxisKey,
        yAxisKey,
        pieNameKey,
        pieDataKey,
        fileName: file.name,
      };
      localStorage.setItem(`chat247-share-${id}`, JSON.stringify(stateToSave));
      
      const currentUrl = new URL(window.location.origin + window.location.pathname);
      currentUrl.searchParams.set('view', AppView.DATA_VISUALIZER);
      currentUrl.searchParams.set('shareId', id);
      
      setShareUrl(currentUrl.toString());
    };

    const handleRemoveDuplicates = useCallback(() => {
        const uniqueData = Array.from(new Set(data.map(row => JSON.stringify(row))))
            // FIX: Cast the result of JSON.parse to the expected DataRow type to ensure type safety.
            // FIX: Explicitly type `rowStr` as a string to resolve an inference issue where it was being treated as 'unknown'.
            .map((rowStr: string) => JSON.parse(rowStr) as DataRow);
        setData(uniqueData);
    }, [data]);

    const handleRemoveRowsWithMissingValues = useCallback(() => {
        const cleanedData = data.filter(row => 
            Object.values(row).every(value => value !== null && value !== undefined && value !== '')
        );
        setData(cleanedData);
    }, [data]);

    const handleResetData = useCallback(() => {
        setData(originalData);
    }, [originalData]);

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
          processFile(e.target.files[0]);
        }
    };
    
    const handleDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
          processFile(e.dataTransfer.files[0]);
        }
    };

    const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const renderChart = () => {
        if (data.length === 0) {
            return <div className="text-center text-slate-500 flex items-center justify-center h-full">No data to display.</div>;
        }

        switch (chartType) {
          case 'bar':
            return (
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey={xAxisKey} stroke="#94a3b8" tick={{ fontSize: 12 }} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
                <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(100, 116, 139, 0.1)' }}/>
                <Legend />
                <Bar dataKey={yAxisKey} fill="#805AD5" />
                <Brush dataKey={xAxisKey} height={30} stroke="#805AD5" fill="#1e293b" />
              </BarChart>
            );
          case 'line':
            return (
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey={xAxisKey} stroke="#94a3b8" tick={{ fontSize: 12 }} />
                <YAxis stroke="#94a3b8" tick={{ fontSize: 12 }} />
                <Tooltip content={<CustomTooltip />} cursor={{ stroke: 'rgba(100, 116, 139, 0.5)', strokeWidth: 1 }}/>
                <Legend />
                <Line type="monotone" dataKey={yAxisKey} stroke="#4FD1C5" strokeWidth={2} dot={false} />
                <Brush dataKey={xAxisKey} height={30} stroke="#4FD1C5" fill="#1e293b" />
              </LineChart>
            );
          case 'pie':
            const pieChartData = data.length > 20 ? data.slice(0, 10) : data;
            return (
              <PieChart>
                <Pie data={pieChartData} dataKey={pieDataKey} nameKey={pieNameKey} cx="50%" cy="50%" outerRadius={100} fill="#8884d8" label>
                  {pieChartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
                </Pie>
                <Tooltip content={<CustomTooltip />}/>
                <Legend />
              </PieChart>
            );
          default: return <div className="text-center text-slate-500">Select a chart type</div>;
        }
    };

    return (
        <div className="animate-fade-in">
          {shareUrl && <ShareModal shareUrl={shareUrl} onClose={() => setShareUrl(null)} />}
          <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
            <div className="flex items-center mb-4">
              <Icon name="data" className="w-8 h-8 mr-3 text-blue-400" />
              <h2 className="text-xl sm:text-2xl font-bold">Data Visualizer</h2>
            </div>
            <p className="text-slate-400 mb-6">
              Create charts instantly. Upload your data (CSV, XLSX), choose a chart type, and select your columns to visualize.
            </p>

            {!file ? (
                <div onDrop={handleDrop} onDragOver={handleDragOver} className="relative bg-slate-900 rounded-lg p-6 sm:p-8 flex flex-col items-center justify-center border-2 border-dashed border-slate-600 hover:border-blue-400 hover:bg-slate-800/50 transition-colors">
                    <input type="file" className="opacity-0 absolute inset-0 w-full h-full cursor-pointer" onChange={handleFileChange} accept=".csv,.xlsx,.xls" disabled={isLoading} />
                    <Icon name="upload" className="w-12 h-12 text-slate-500 mb-4" />
                    {isLoading ? <p className="text-slate-300">Processing file...</p> : (
                        <>
                            <p className="text-slate-400">Drag & drop your file here, or click to upload</p>
                            <p className="text-sm text-slate-500">Supports: CSV, XLSX, XLS</p>
                        </>
                    )}
                </div>
            ) : (
                <div className="space-y-6 animate-fade-in-zoom">
                    <div className="bg-slate-900 rounded-lg p-4 flex flex-col sm:flex-row justify-between items-center gap-4">
                        <p className="text-slate-300">File: <span className="font-semibold text-blue-300">{file.name}</span></p>
                        <div className="flex gap-2">
                           <button onClick={handleSaveAndShare} className="text-sm bg-green-600 hover:bg-green-700 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center justify-center gap-2">
                                <Icon name="share" className="w-4 h-4" /> Save & Share
                           </button>
                           <button onClick={() => { setFile(null); setData([]); setOriginalData([]); setHeaders([]); }} className="text-sm bg-red-600 hover:bg-red-700 text-white font-medium py-2 px-4 rounded-lg transition-colors">Change file</button>
                        </div>
                    </div>

                    <div className="bg-slate-900 rounded-lg p-4">
                        <h3 className="font-bold mb-4">Data Cleaning Tools</h3>
                        <p className="text-sm text-slate-500 mb-4">Apply cleaning operations to the current dataset. This will affect the charts below.</p>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <button onClick={handleRemoveDuplicates} className="bg-slate-700 hover:bg-slate-600 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center justify-center gap-2">
                                <Icon name="copy" className="w-4 h-4" /> Remove Duplicates
                            </button>
                            <button onClick={handleRemoveRowsWithMissingValues} className="bg-slate-700 hover:bg-slate-600 text-white font-medium py-2 px-4 rounded-lg transition-colors flex items-center justify-center gap-2">
                                <Icon name="trash" className="w-4 h-4" /> Remove Missing
                            </button>
                            <button onClick={handleResetData} disabled={JSON.stringify(data) === JSON.stringify(originalData)} className="bg-slate-700 hover:bg-slate-600 text-white font-medium py-2 px-4 rounded-lg transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                                <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
                                </svg>
                                Reset Data
                            </button>
                        </div>
                    </div>

                    <div className="bg-slate-900 rounded-lg p-4">
                        <h3 className="font-bold mb-4">Chart Configuration</h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-400 mb-2">Chart Type</label>
                                <div className="flex space-x-1 bg-slate-700 p-1 rounded-lg">
                                    {(['bar', 'line', 'pie'] as ChartType[]).map(type => (
                                        <button key={type} onClick={() => setChartType(type)} className={`flex-1 capitalize py-2 px-3 rounded-md text-sm transition-colors ${chartType === type ? 'bg-blue-600 text-white' : 'hover:bg-slate-600'}`}>
                                            {type}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            {chartType === 'pie' ? (
                                <>
                                    <div className="col-span-1">
                                        <label htmlFor="pieNameKey" className="block text-sm font-medium text-slate-400 mb-2">Category Column</label>
                                        <select id="pieNameKey" value={pieNameKey} onChange={e => setPieNameKey(e.target.value)} className="w-full bg-slate-700 text-white rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                                            {headers.map(h => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                    <div className="col-span-1">
                                        <label htmlFor="pieDataKey" className="block text-sm font-medium text-slate-400 mb-2">Value Column</label>
                                        <select id="pieDataKey" value={pieDataKey} onChange={e => setPieDataKey(e.target.value)} className="w-full bg-slate-700 text-white rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                                            {headers.map(h => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                </>
                            ) : (
                                <>
                                    <div className="col-span-1">
                                        <label htmlFor="xAxisKey" className="block text-sm font-medium text-slate-400 mb-2">X-Axis</label>
                                        <select id="xAxisKey" value={xAxisKey} onChange={e => setXAxisKey(e.target.value)} className="w-full bg-slate-700 text-white rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                                            {headers.map(h => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                    <div className="col-span-1">
                                        <label htmlFor="yAxisKey" className="block text-sm font-medium text-slate-400 mb-2">Y-Axis</label>
                                        <select id="yAxisKey" value={yAxisKey} onChange={e => setYAxisKey(e.target.value)} className="w-full bg-slate-700 text-white rounded-lg p-2 focus:ring-2 focus:ring-blue-500 focus:outline-none">
                                            {headers.map(h => <option key={h} value={h}>{h}</option>)}
                                        </select>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                    
                    <div className="bg-slate-900 rounded-lg p-4 h-[50vh] flex flex-col">
                        {data.length > 50 && (chartType === 'bar' || chartType === 'line') && (
                            <p className="text-xs text-yellow-400 mb-2 text-center flex-shrink-0">
                                Dataset is large ({data.length} rows). Use the navigator below the chart to zoom and pan.
                            </p>
                        )}
                         {data.length > 20 && chartType === 'pie' && (
                            <p className="text-xs text-yellow-400 mb-2 text-center flex-shrink-0">
                                Dataset is large ({data.length} categories). Displaying first 10 for clarity.
                            </p>
                        )}
                        <ResponsiveContainer width="100%" height="100%">
                            {renderChart()}
                        </ResponsiveContainer>
                    </div>
                </div>
            )}
            {error && <div className="mt-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}
          </div>
        </div>
    );
};

export default DataVisualizerView;