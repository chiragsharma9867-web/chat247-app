import React, { useState, useCallback, DragEvent, useEffect } from 'react';
import Icon from './Icon';
import ShareModal from './ShareModal';
import { 
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer 
} from 'recharts';
import { read, utils } from 'xlsx';
import { generateText, generateTextStream, getApiKey } from '../lib/api';
import { AppView, logActivity } from '../types';

const RECENT_PROMPTS_KEY = 'chat247-recent-prompts-AiDashboardGenerator';
const MAX_RECENT_PROMPTS = 5;

const updateRecentPrompts = (prompt: string, key: string) => {
    if (!prompt.trim()) return;
    const stored = localStorage.getItem(key);
    let recent: string[] = stored ? JSON.parse(stored) : [];
    recent = [prompt, ...recent.filter(p => p !== prompt)];
    recent = recent.slice(0, MAX_RECENT_PROMPTS);
    localStorage.setItem(key, JSON.stringify(recent));
    return recent;
};

interface DataRow {
  [key: string]: string | number;
}

// Interfaces for the AI-generated dashboard structure
interface BaseItem {
  type: 'KPI' | 'BAR' | 'LINE' | 'PIE' | 'DONUT' | 'SCATTER' | 'TABLE';
  title: string;
  description: string;
  colSpan: number;
}

interface KpiItem extends BaseItem {
  type: 'KPI';
  value: string;
}
interface BarChartItem extends BaseItem {
  type: 'BAR';
  xAxis: string;
  yAxis: string;
}
interface LineChartItem extends BaseItem {
  type: 'LINE';
  xAxis: string;
  yAxis: string;
}
interface PieChartItem extends BaseItem {
  type: 'PIE';
  nameKey: string;
  dataKey: string;
}
interface DonutChartItem extends BaseItem {
  type: 'DONUT';
  nameKey: string;
  dataKey: string;
}
interface ScatterChartItem extends BaseItem {
  type: 'SCATTER';
  xAxis: string;
  yAxis: string;
}
interface TableItem extends BaseItem {
  type: 'TABLE';
  columns: string[];
}
type DashboardItem = KpiItem | BarChartItem | LineChartItem | PieChartItem | DonutChartItem | ScatterChartItem | TableItem;

interface DashboardConfig {
    title: string;
    summary: string;
    layout: DashboardItem[];
}

type GenerationStatus = 'idle' | 'analyzing' | 'streaming' | 'correcting' | 'done' | 'error';

const COLORS = ['#3b82f6', '#10b981', '#f97316', '#8b5cf6', '#ec4899', '#06b6d4'];

const renderWithBold = (text: string) => {
    if (!text) return null;
    return text.split(/(\*\*.*?\*\*)/g).map((part, index) => {
        if (part.startsWith('**') && part.endsWith('**')) {
            return <strong key={index} className="text-purple-300">{part.slice(2, -2)}</strong>;
        }
        return part;
    });
};

// Helper component for KPI cards
const KpiCard: React.FC<{ item: KpiItem }> = ({ item }) => (
  <div className="bg-sky-950 p-6 rounded-xl shadow-lg flex flex-col justify-between border border-sky-800/50 h-full printable-widget">
    <div>
      <h4 className="text-sky-300 text-sm font-medium truncate">{item.title}</h4>
      <p className="text-3xl sm:text-4xl font-bold text-white my-2 truncate">{item.value}</p>
    </div>
    <p className="text-sky-500 text-xs truncate">{item.description}</p>
  </div>
);

// Helper component for Table cards
const TableCard: React.FC<{ item: TableItem, data: DataRow[] }> = ({ item, data }) => {
  const isLargeData = data.length > 50;
  const tableData = isLargeData ? data.slice(0, 5) : data;

  return (
    <div className="bg-sky-950 p-4 rounded-xl shadow-lg border border-sky-800/50 h-full flex flex-col printable-widget">
      <h4 className="font-bold text-sky-200 mb-2">{item.title}</h4>
      <p className="text-sky-400 text-sm mb-4 flex-shrink-0">{item.description}</p>
      {isLargeData && (
          <p className="text-xs text-yellow-400 mb-2 flex-shrink-0">
              Dataset is large ({data.length} rows). Displaying first 5 rows for clarity.
          </p>
      )}
      <div className="w-full flex-grow overflow-auto">
        <table className="w-full text-sm text-left text-slate-300">
          <thead className="text-xs text-sky-300 uppercase bg-sky-900 sticky top-0">
            <tr>
              {item.columns && Array.isArray(item.columns) && item.columns.map(col => <th key={col} className="px-6 py-3 truncate max-w-xs">{col}</th>)}
            </tr>
          </thead>
          <tbody>
            {item.columns && Array.isArray(item.columns) && tableData.map((row, rowIndex) => (
              <tr key={rowIndex} className="bg-sky-950 border-b border-sky-900 hover:bg-sky-900/50">
                {item.columns.map(col => <td key={col} className="px-6 py-4 truncate max-w-xs">{String(row[col])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

// Helper component for chart cards
const ChartCard: React.FC<{ item: BarChartItem | LineChartItem | PieChartItem | DonutChartItem | ScatterChartItem, data: DataRow[] }> = ({ item, data }) => {
  const isLargeData = data.length > 50;
  const chartData = isLargeData ? data.slice(0, 5) : data;
  
  const truncate = (str: unknown) => {
    if (typeof str !== 'string') return String(str);
    return str.length > 15 ? `${str.substring(0, 12)}...` : str;
  };
  
  const angledTick = (props: any) => {
    const { x, y, payload } = props;
    return (
      <g transform={`translate(${x},${y})`}>
        <text x={0} y={0} dy={16} textAnchor="end" fill="#38bdf8" transform="rotate(-35)" fontSize={10}>
          {truncate(payload.value)}
        </text>
      </g>
    );
  };

  const renderChart = () => {
    const tooltipWrapperStyle = { maxWidth: 250, wordWrap: 'break-word' as const };
    const tooltipContentStyle = { backgroundColor: '#082f49', border: '1px solid #075985' };
    
    const pieLabel = ({ cx, cy, midAngle, innerRadius, outerRadius, percent }: any) => {
      if (percent < 0.05) return null; // Hide label for small slices
      const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
      const x = cx + radius * Math.cos(-midAngle * (Math.PI / 180));
      const y = cy + radius * Math.sin(-midAngle * (Math.PI / 180));
      return (
        <text x={x} y={y} fill="white" textAnchor={x > cx ? 'start' : 'end'} dominantBaseline="central" fontSize={12}>
          {`${(percent * 100).toFixed(0)}%`}
        </text>
      );
    };

    switch (item.type) {
      case 'BAR':
        return (
          <BarChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 25 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#042f46" />
            <XAxis dataKey={item.xAxis} stroke="#38bdf8" tick={angledTick} interval={0} />
            <YAxis stroke="#38bdf8" tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={tooltipContentStyle} wrapperStyle={tooltipWrapperStyle} cursor={{fill: '#0c4a6e'}}/>
            <Bar dataKey={item.yAxis} fill="#3b82f6" />
          </BarChart>
        );
      case 'LINE':
        return (
          <LineChart data={chartData} margin={{ top: 5, right: 20, left: -10, bottom: 25 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#042f46" />
            <XAxis dataKey={item.xAxis} stroke="#38bdf8" tick={angledTick} interval={0} />
            <YAxis stroke="#38bdf8" tick={{ fontSize: 10 }} />
            <Tooltip contentStyle={tooltipContentStyle} wrapperStyle={tooltipWrapperStyle} cursor={{fill: '#0c4a6e'}}/>
            <Line type="monotone" dataKey={item.yAxis} stroke="#10b981" strokeWidth={2} />
          </LineChart>
        );
      case 'PIE':
        return (
          <PieChart>
            <Pie data={chartData} dataKey={item.dataKey} nameKey={item.nameKey} cx="50%" cy="50%" outerRadius={80} fill="#8884d8" labelLine={false} label={pieLabel}>
              {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipContentStyle} wrapperStyle={tooltipWrapperStyle}/>
            <Legend formatter={truncate} />
          </PieChart>
        );
      case 'DONUT':
        return (
          <PieChart>
            <Pie data={chartData} dataKey={item.dataKey} nameKey={item.nameKey} cx="50%" cy="50%" innerRadius={60} outerRadius={80} fill="#8884d8" labelLine={false} label={pieLabel}>
              {chartData.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}
            </Pie>
            <Tooltip contentStyle={tooltipContentStyle} wrapperStyle={tooltipWrapperStyle}/>
            <Legend formatter={truncate} />
          </PieChart>
        );
      case 'SCATTER':
        return (
          <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#042f46" />
            <XAxis type="number" dataKey={item.xAxis} name={item.xAxis} stroke="#38bdf8" tick={{ fontSize: 10 }} />
            <YAxis type="number" dataKey={item.yAxis} name={item.yAxis} stroke="#38bdf8" tick={{ fontSize: 10 }} />
            <Tooltip cursor={{ strokeDasharray: '3 3' }} contentStyle={tooltipContentStyle} wrapperStyle={tooltipWrapperStyle} />
            <Scatter name={item.title} data={chartData} fill="#f97316" />
          </ScatterChart>
        );
      default: return null;
    }
  };
  return (
    <div className="bg-sky-950 p-4 rounded-xl shadow-lg border border-sky-800/50 flex flex-col h-full printable-widget">
      <h4 className="font-bold text-sky-200 mb-2 truncate">{item.title}</h4>
      <p className="text-sky-400 text-sm mb-4 flex-shrink-0 truncate">{item.description}</p>
      {isLargeData && (
          <p className="text-xs text-yellow-400 mb-2 text-center flex-shrink-0">
              Dataset is large ({data.length} rows). Displaying first 5 rows in the chart.
          </p>
      )}
      <div className="w-full flex-grow h-80">
        <ResponsiveContainer width="100%" height="100%">
          {renderChart()}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

const AiDashboardGeneratorView: React.FC = () => {
  const [file, setFile] = useState<File | null>(null);
  const [data, setData] = useState<DataRow[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [prompt, setPrompt] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig | null>(null);
  const [generationStatus, setGenerationStatus] = useState<GenerationStatus>('idle');
  const [rawWidgetJson, setRawWidgetJson] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('shareId');
    if (shareId && shareId.startsWith('dashboard-')) {
        const savedStateJSON = localStorage.getItem(`chat247-share-${shareId}`);
        if (savedStateJSON) {
            try {
                const savedState = JSON.parse(savedStateJSON);
                setData(savedState.data || []);
                setHeaders(savedState.headers || []);
                setDashboardConfig(savedState.dashboardConfig || null);
                if (savedState.fileName) {
                  setFile({ name: savedState.fileName } as File);
                }
                setGenerationStatus('done');
            } catch (e) {
                console.error("Failed to load shared dashboard", e);
                setError("Could not load the shared dashboard. The link may be invalid or expired.");
            }
        }
    }
    const stored = localStorage.getItem(RECENT_PROMPTS_KEY);
    if (stored) {
        setRecentPrompts(JSON.parse(stored));
    }
  }, []);

  const generateDashboardWithRetries = useCallback(async (parsedData: DataRow[], fileHeaders: string[], userPrompt: string) => {
    setIsAnalyzing(true);
    setError(null);

    // Initial setup for the first attempt
    if (retryCount === 0) {
        setDashboardConfig(null);
        setRawWidgetJson('');
        setGenerationStatus('analyzing');
    }
    
    try {
        if (!getApiKey()) {
            setError("No API key configured. Please set your API key in Settings.");
            setGenerationStatus('error');
            return;
        }
        const sampleData = [ fileHeaders.join(','), ...parsedData.slice(0, 5).map(row => fileHeaders.map(h => row[h]).join(',')) ].join('\n');

        // Only fetch summary on the first attempt
        if (retryCount === 0) {
             const summaryPrompt = `Based on the user's request ("${userPrompt}") and the following data sample, generate a short dashboard title and a 1-2 sentence summary. **Bold key insights** in the summary using Markdown. Return ONLY a valid JSON object: {"title": string, "summary": string}. Data Sample: \`\`\`${sampleData}\`\`\``;
            const summaryResponse = await generateText(summaryPrompt, { jsonMode: true });
            const initialConfig = JSON.parse(summaryResponse);
            setDashboardConfig({ ...initialConfig, layout: [] });
            setGenerationStatus('streaming');
        }

        const widgetPrompt = `Based on the user request ("${userPrompt}") and data sample, generate a JSON object for a dashboard layout. Widgets must have 'type', 'title', 'description', and 'colSpan'. 'colSpan' is 1, 2, or 4 for a 4-column grid. KPIs should be 'colSpan: 1'. Place KPIs at the top. Available types: KPI, BAR, LINE, PIE, DONUT, SCATTER, TABLE. Chart widgets need 'xAxis'/'yAxis' or 'nameKey'/'dataKey'. Table widgets need 'columns'. KPI widgets need a calculated 'value'. ALL column names used MUST EXACTLY match the headers: [${fileHeaders.join(', ')}]. Data sample: \`\`\`${sampleData}\`\`\`. Return ONLY a single JSON object with a root key "layout" which contains the array of widget objects, like so: {"layout": [...]}. No commentary, no markdown fences.`;

        let accumulatedJson = '';
        for await (const chunk of generateTextStream(widgetPrompt)) {
            accumulatedJson += chunk;
            setRawWidgetJson(accumulatedJson);
        }
        
        // Clean, Parse, and Finalize
        let cleanedJson = accumulatedJson.trim();
        const jsonMatch = cleanedJson.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (jsonMatch && jsonMatch[1]) {
            cleanedJson = jsonMatch[1];
        }

        const parsed = JSON.parse(cleanedJson);
        
        let layoutArray: any[] = [];
        if (Array.isArray(parsed)) {
            layoutArray = parsed; // Handle case where AI returns array directly
        } else if (parsed && Array.isArray(parsed.layout)) {
            layoutArray = parsed.layout; // Handle case where AI returns an object with a 'layout' key
        }

        const validateAndFilterLayout = (layout: any[], headers: string[]): DashboardItem[] => {
            if (!Array.isArray(layout)) return [];
            return layout.filter(item => {
              if (!item || !item.type || !item.title) return false;
              switch (item.type) {
                case 'KPI':
                  return typeof item.value === 'string' && item.value.length > 0;
                case 'BAR':
                case 'LINE':
                case 'SCATTER':
                  return item.xAxis && headers.includes(item.xAxis) && item.yAxis && headers.includes(item.yAxis);
                case 'PIE':
                case 'DONUT':
                  return item.nameKey && headers.includes(item.nameKey) && item.dataKey && headers.includes(item.dataKey);
                case 'TABLE':
                  return Array.isArray(item.columns) && item.columns.every(col => typeof col === 'string' && headers.includes(col));
                default:
                  return false; // Unknown type
              }
            });
        };

        const validatedLayout = validateAndFilterLayout(layoutArray, fileHeaders);
        
        if (validatedLayout.length === 0 && Array.isArray(layoutArray) && layoutArray.length > 0) {
            throw new Error("The AI generated a dashboard, but it was not compatible with your data's columns. Please try rephrasing your prompt to be more specific.");
        }

        setDashboardConfig(prev => ({ ...prev!, layout: validatedLayout }));
        setGenerationStatus('done');
        setIsAnalyzing(false);
        setRetryCount(0); // Success, reset retry counter
    } catch (err) {
      let errorMessage = 'An unknown error occurred';
      let errorStatus: string | number | undefined = undefined;

      if (err instanceof Error) {
        errorMessage = err.message;
        // Attempt to get status from a potential custom error object from the SDK
        errorStatus = (err as any).status;
      } else if (typeof err === 'object' && err !== null) {
        errorMessage = (err as any).message || JSON.stringify(err);
        errorStatus = (err as any).status;
      } else {
        errorMessage = String(err);
      }
      
      if ((errorMessage?.includes('503') || errorStatus === 'UNAVAILABLE') && retryCount < 3) {
          console.warn(`AI service unavailable, retrying... (Attempt ${retryCount + 1})`);
          const delay = Math.pow(2, retryCount) * 1000; // Exponential backoff
          setRetryCount(prev => prev + 1);
          setTimeout(() => generateDashboardWithRetries(parsedData, fileHeaders, userPrompt), delay);
      } else {
          console.error('Dashboard generation failed after retries:', err);
          setError(errorMessage || "The AI failed to generate a valid dashboard. The data might be complex or the request ambiguous. Try rephrasing your prompt.");
          setGenerationStatus('error');
          setIsAnalyzing(false);
          setRetryCount(0);
      }
    }
  }, [retryCount]);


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
    setDashboardConfig(null);
    setData([]);
    setHeaders([]);
    setPrompt('');
    setGenerationStatus('idle');
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const result = e.target?.result;
        if (!result) throw new Error("Could not read file data.");
        const workbook = isCsv ? read(result as string, { type: 'string' }) : read(result as ArrayBuffer, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        if (!sheetName) throw new Error("File contains no sheets.");
        const worksheet = workbook.Sheets[sheetName];
        let parsedData: DataRow[] = utils.sheet_to_json(worksheet, { defval: "" });
        if (parsedData.length === 0) throw new Error("File sheet is empty.");
        parsedData = parsedData.map(row => {
            const newRow: DataRow = {};
            for (const key in row) {
                const value = row[key];
                if (typeof value === 'string' && !isNaN(Number(value)) && value.trim() !== '') {
                    newRow[key] = Number(value);
                } else { newRow[key] = value; }
            }
            return newRow;
        });
        const fileHeaders = Object.keys(parsedData[0] || {});
        if (fileHeaders.length === 0) throw new Error("Could not parse headers from the file.");
        setData(parsedData);
        setHeaders(fileHeaders);
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        setError(`Error parsing file: ${errorMessage}`);
        setFile(null);
        setData([]);
      } finally {
        setIsLoading(false);
      }
    };
    reader.onerror = () => { setError('Failed to read the file.'); setIsLoading(false); }
    if (isCsv) reader.readAsText(selectedFile);
    else if (isExcel) reader.readAsArrayBuffer(selectedFile);
  }, []);
  
  const handleGenerateDashboard = useCallback(() => {
    if (!prompt.trim()) { setError("Please tell the AI what you want to visualize."); return; }
    if (data.length > 0 && headers.length > 0) {
        const updatedPrompts = updateRecentPrompts(prompt, RECENT_PROMPTS_KEY);
        setRecentPrompts(updatedPrompts);
        logActivity(AppView.AI_DASHBOARD_GENERATOR, 'Generated AI Dashboard', prompt);
        setRetryCount(0); // Reset retries before starting a new generation
        generateDashboardWithRetries(data, headers, prompt);
    } else { setError("No data loaded to analyze."); }
  }, [prompt, data, headers, generateDashboardWithRetries]);

  const handleEditDashboard = useCallback(async () => {
    if (!editPrompt.trim() || !dashboardConfig) {
      setError("Please enter an edit instruction.");
      return;
    }
    setIsAnalyzing(true);
    setError(null);
    setGenerationStatus('streaming');
    setRawWidgetJson('');

    try {
        if (!getApiKey()) {
            setError("No API key configured. Please set your API key in Settings.");
            setGenerationStatus('error');
            return;
        }
        const currentLayoutJson = JSON.stringify(dashboardConfig.layout, null, 2);
        const editPromptFull = `You are a data visualization assistant. I have an existing dashboard layout in JSON format. Please modify it based on my request. Only return the complete, new JSON layout.

        **Current Dashboard Layout JSON:**
        \`\`\`json
        ${currentLayoutJson}
        \`\`\`

        **Modification Request:** "${editPrompt}"

        **Available Data Headers:** [${headers.join(', ')}]

        Important Rules:
        1. Your entire response MUST be a single, raw JSON object containing the new layout array: \`{"layout": [...]}\`.
        2. Do NOT include any commentary, explanations, or markdown fences.
        3. All column names used in 'xAxis', 'yAxis', 'nameKey', 'dataKey', or 'columns' MUST EXACTLY match the provided headers.
        4. 'colSpan' must be a number (1, 2, or 4).
        5. The types must be one of: KPI, BAR, LINE, PIE, DONUT, SCATTER, TABLE.`;

        let accumulatedJson = '';
        for await (const chunk of generateTextStream(editPromptFull)) {
            accumulatedJson += chunk;
            setRawWidgetJson(accumulatedJson);
        }

        let cleanedJson = accumulatedJson.trim();
        const jsonMatch = cleanedJson.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
        if (jsonMatch && jsonMatch[1]) {
            cleanedJson = jsonMatch[1];
        }

        const parsed = JSON.parse(cleanedJson);
        
        let layoutArray: any[] = [];
        if (Array.isArray(parsed)) {
            layoutArray = parsed; // Handle case where AI returns array directly
        } else if (parsed && Array.isArray(parsed.layout)) {
            layoutArray = parsed.layout; // Handle case where AI returns an object with a 'layout' key
        }
        
        const validateAndFilterLayout = (layout: any[], headers: string[]): DashboardItem[] => {
            if (!Array.isArray(layout)) return [];
            return layout.filter(item => {
              if (!item || !item.type || !item.title) return false;
              switch (item.type) {
                case 'KPI': return typeof item.value === 'string' && item.value.length > 0;
                case 'BAR': case 'LINE': case 'SCATTER': return item.xAxis && headers.includes(item.xAxis) && item.yAxis && headers.includes(item.yAxis);
                case 'PIE': case 'DONUT': return item.nameKey && headers.includes(item.nameKey) && item.dataKey && headers.includes(item.dataKey);
                case 'TABLE': return Array.isArray(item.columns) && item.columns.every(col => typeof col === 'string' && headers.includes(col));
                default: return false;
              }
            });
        };
        const validatedLayout = validateAndFilterLayout(layoutArray, headers);

        if (validatedLayout.length === 0 && Array.isArray(layoutArray) && layoutArray.length > 0) {
            throw new Error("The AI generated an edited dashboard, but it was not compatible with your data's columns. Please try again.");
        }
        setDashboardConfig(prev => prev ? { ...prev, layout: validatedLayout } : null);
        setEditPrompt('');
    } catch (err) {
        console.error("Dashboard edit failed:", err);
        const errorMessage = err instanceof Error ? err.message : String(err);
        setError(errorMessage || "The AI failed to edit the dashboard. Please try again.");
    } finally {
        setIsAnalyzing(false);
        setGenerationStatus('done');
        setRawWidgetJson('');
    }
  }, [editPrompt, dashboardConfig, headers]);

  const handleStartOver = useCallback(() => {
    setDashboardConfig(null);
    setPrompt('');
    setEditPrompt('');
    setError(null);
    setGenerationStatus('idle');
    setRawWidgetJson('');
    setRetryCount(0);
  }, []);

  const handleSaveAndShare = () => {
    if (!dashboardConfig || !file) {
      setError("Please generate a dashboard before sharing.");
      return;
    }
    const id = `dashboard-${Date.now()}`;
    const stateToSave = {
      dashboardConfig,
      data,
      headers,
      fileName: file.name,
    };
    localStorage.setItem(`chat247-share-${id}`, JSON.stringify(stateToSave));
    
    const currentUrl = new URL(window.location.origin + window.location.pathname);
    currentUrl.searchParams.set('view', AppView.AI_DASHBOARD_GENERATOR);
    currentUrl.searchParams.set('shareId', id);
    
    setShareUrl(currentUrl.toString());
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); e.stopPropagation();
  };

  const getStatusMessage = () => {
    if (retryCount > 0) return `AI is busy, retrying... (Attempt ${retryCount}/3)`;
    switch (generationStatus) {
        case 'analyzing': return 'Performing initial analysis...';
        case 'streaming': return 'Generating dashboard widgets...';
        default: return 'Our AI is building your dashboard...';
    }
  };

  return (
    <div className="animate-fade-in">
      {shareUrl && <ShareModal shareUrl={shareUrl} onClose={() => setShareUrl(null)} />}
      <div className="bg-slate-800 border border-slate-700/50 p-4 sm:p-6 rounded-lg shadow-lg">
        <div className="flex items-center mb-4">
          <Icon name="magic" className="w-8 h-8 mr-3 text-purple-400" />
          <h2 className="text-xl sm:text-2xl font-bold">AI Dashboard Generator</h2>
        </div>
        <p className="text-slate-400 mb-6">
          Upload your data, describe the insights you need, and our AI will construct a complete, beautiful dashboard for you.
        </p>
        
        {!file ? (
            <div onDrop={handleDrop} onDragOver={handleDragOver} className="relative bg-slate-900 rounded-lg p-6 sm:p-8 flex flex-col items-center justify-center border-2 border-dashed border-slate-600 hover:border-purple-400 hover:bg-slate-800/50 transition-colors">
              <input type="file" className="opacity-0 absolute inset-0 w-full h-full cursor-pointer" onChange={handleFileChange} accept=".csv,.xlsx,.xls" disabled={isLoading || isAnalyzing} />
              <Icon name="upload" className="w-12 h-12 text-slate-500 mb-4" />
              {isLoading ? <p className="text-slate-300">Processing file...</p> : (
                <>
                  <p className="text-slate-400">Drag & drop your file here, or click to upload</p>
                  <p className="text-sm text-slate-500">Supports: CSV, XLSX, XLS</p>
                </>
              )}
            </div>
        ) : (
          <>
            {generationStatus === 'idle' && (
              <div className="bg-slate-900 rounded-lg p-4 animate-fade-in-zoom space-y-2">
                  <p className="text-slate-300">File loaded: <span className="font-semibold text-purple-300">{file.name}</span></p>
                  <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={3} className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-purple-500 focus:outline-none transition-shadow" placeholder="e.g., 'Show me the total sales by region' or 'What is the correlation between price and customer rating?'"/>
                  {recentPrompts.length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap !pt-1 !pb-2">
                        <span className="text-sm text-slate-400 flex-shrink-0">Recent:</span>
                        {recentPrompts.map((p, i) => (
                        <button
                            key={i}
                            onClick={() => setPrompt(p)}
                            className="bg-slate-600 hover:bg-slate-500 text-slate-300 px-3 py-1 text-xs rounded-full transition-colors truncate max-w-xs"
                            title={p}
                        >
                            {p}
                        </button>
                        ))}
                    </div>
                  )}
                  <button onClick={handleGenerateDashboard} disabled={isAnalyzing || isLoading} className="w-full bg-gradient-to-br from-purple-500 to-purple-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-purple-500/20 hover:shadow-xl hover:shadow-purple-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 flex items-center justify-center">
                      Generate Dashboard
                  </button>
              </div>
            )}

            {error && <div className="mt-4 p-3 bg-red-900/50 text-red-300 border border-red-700 rounded-lg">{error}</div>}

            {isAnalyzing && (
                <div className="text-center py-8 text-slate-400">
                    <div className="w-8 h-8 border-t-2 border-purple-400 rounded-full animate-spin mx-auto mb-4"></div>
                    <p>{getStatusMessage()}</p>
                    {generationStatus === 'streaming' && rawWidgetJson && (
                      <pre className="mt-4 bg-slate-900 text-left text-xs text-slate-500 p-2 rounded-md h-24 overflow-y-auto whitespace-pre-wrap break-all">
                        <code>{rawWidgetJson}</code>
                      </pre>
                    )}
                </div>
            )}
            
            {dashboardConfig && (
                <div id="dashboard-container" className="mt-6 animate-fade-in-zoom">
                    <div className={`printable-dashboard-area bg-slate-900/50 p-4 sm:p-6 rounded-xl border border-slate-700 transition-opacity ${isAnalyzing ? 'opacity-50' : ''}`}>
                        <div className="mb-6 border-b border-slate-700 pb-4 flex justify-between items-start flex-wrap gap-4">
                            <div>
                                <h3 className="text-2xl md:text-3xl font-bold text-purple-300">{dashboardConfig.title}</h3>
                                <p className="text-slate-400 mt-1">{renderWithBold(dashboardConfig.summary)}</p>
                            </div>
                            <div className="flex gap-2 flex-shrink-0">
                                <button
                                    onClick={handleSaveAndShare}
                                    className="bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
                                >
                                    <Icon name="share" className="w-5 h-5" />
                                    <span>Save & Share</span>
                                </button>
                                <button
                                    id="export-button"
                                    onClick={() => window.print()}
                                    className="bg-slate-600 hover:bg-slate-500 text-white font-bold py-2 px-4 rounded-lg transition-colors flex items-center gap-2"
                                >
                                    <Icon name="download" className="w-5 h-5" />
                                    <span>Export as PDF</span>
                                </button>
                            </div>
                        </div>

                        {dashboardConfig.layout.length > 0 ? (
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                             {dashboardConfig.layout.map((item, index) => {
                                 const colSpanClass = `md:col-span-${Math.min(item.colSpan || 1, 4)}`;
                                 if (item.type === 'KPI') {
                                     return <div key={index} className={colSpanClass}><KpiCard item={item} /></div>;
                                 }
                                 if (item.type === 'TABLE') {
                                    return <div key={index} className={`md:col-span-${Math.min(item.colSpan || 4, 4)}`}><TableCard item={item} data={data} /></div>;
                                 }
                                 return <div key={index} className={`md:col-span-${Math.min(item.colSpan || 2, 4)}`}><ChartCard item={item} data={data} /></div>;
                             })}
                          </div>
                        ) : (
                          isAnalyzing && <div className="text-center text-slate-500 py-4">Loading widgets...</div>
                        )}
                    </div>
                    
                    <div id="refine-controls" className="mt-8">
                        <div className="bg-slate-900/50 p-4 sm:p-6 rounded-xl border border-slate-700">
                            <h3 className="text-xl font-bold text-purple-300 mb-2 flex items-center">
                                <Icon name="magic" className="w-6 h-6 mr-2" />
                                Refine Dashboard
                            </h3>
                            <p className="text-slate-400 mb-4 text-sm">Request changes, add new charts, or modify existing ones.</p>
                            <textarea
                                value={editPrompt}
                                onChange={(e) => setEditPrompt(e.target.value)}
                                rows={2}
                                className="w-full bg-slate-700 text-white rounded-lg p-3 focus:ring-2 focus:ring-purple-500 focus:outline-none transition-shadow"
                                placeholder="e.g., 'Change the bar chart to a line chart' or 'Add a KPI for the total number of records'"
                                disabled={isAnalyzing}
                            />
                            <div className="mt-4 flex flex-col sm:flex-row gap-2">
                                <button
                                    onClick={handleEditDashboard}
                                    disabled={isAnalyzing || !editPrompt.trim()}
                                    className="flex-1 bg-gradient-to-br from-purple-500 to-purple-600 text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 shadow-lg shadow-purple-500/20 hover:shadow-xl hover:shadow-purple-500/30 transform hover:-translate-y-1 active:scale-95 disabled:shadow-none disabled:transform-none disabled:bg-slate-500 disabled:from-slate-500 disabled:to-slate-500 flex items-center justify-center"
                                >
                                    {isAnalyzing ? <><div className="w-5 h-5 border-t-2 border-white rounded-full animate-spin mr-2"></div>Updating...</> : 'Apply Changes'}
                                </button>
                                <button
                                    onClick={handleStartOver}
                                    disabled={isAnalyzing}
                                    className="flex-1 bg-slate-600 hover:bg-slate-500 text-white font-bold py-3 px-4 rounded-lg transition-colors disabled:opacity-50"
                                >
                                    Start Over
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default AiDashboardGeneratorView;