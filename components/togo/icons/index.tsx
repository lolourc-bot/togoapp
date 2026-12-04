/**
 * TOGO's icon set: Phosphor (regular weight), chosen 2026-12-04 to replace Lucide.
 * Exports keep the old Lucide names so screens only changed their import line. Lucide-style props still work:
 * strokeWidth ≥ 2.5 → bold, ≤ 1.25 → light, a solid `fill` colour → the filled glyph.
 */
import type { CSSProperties, ReactElement, SVGProps } from "react";
import {
  Archive as PhArchive, ArrowCounterClockwise as PhArrowCounterClockwise, ArrowDown as PhArrowDown, ArrowDownLeft as PhArrowDownLeft, ArrowLeft as PhArrowLeft, ArrowRight as PhArrowRight, ArrowSquareOut as PhArrowSquareOut, ArrowUp as PhArrowUp, ArrowsClockwise as PhArrowsClockwise, ArrowsLeftRight as PhArrowsLeftRight, Barbell as PhBarbell, BatteryEmpty as PhBatteryEmpty, BatteryFull as PhBatteryFull, BatteryLow as PhBatteryLow, BatteryMedium as PhBatteryMedium, Bed as PhBed, Bell as PhBell, BellRinging as PhBellRinging, Bicycle as PhBicycle, BookOpen as PhBookOpen, BowlFood as PhBowlFood, Briefcase as PhBriefcase, Buildings as PhBuildings, Calculator as PhCalculator, CalendarBlank as PhCalendarBlank, CalendarCheck as PhCalendarCheck, CalendarDots as PhCalendarDots, CalendarPlus as PhCalendarPlus, Camera as PhCamera, CaretDown as PhCaretDown, CaretLeft as PhCaretLeft, CaretRight as PhCaretRight, CaretUp as PhCaretUp, ChartBar as PhChartBar, Chat as PhChat, ChatCircle as PhChatCircle, Check as PhCheck, CheckCircle as PhCheckCircle, CheckSquare as PhCheckSquare, Checks as PhChecks, Circle as PhCircle, Clock as PhClock, CloudRain as PhCloudRain, Coffee as PhCoffee, Compass as PhCompass, Confetti as PhConfetti, Copy as PhCopy, CopySimple as PhCopySimple, CreditCard as PhCreditCard, CurrencyDollar as PhCurrencyDollar, DotsSixVertical as PhDotsSixVertical, DotsThree as PhDotsThree, DotsThreeVertical as PhDotsThreeVertical, DownloadSimple as PhDownloadSimple, Drop as PhDrop, Envelope as PhEnvelope, Eye as PhEye, EyeSlash as PhEyeSlash, FileText as PhFileText, FileXls as PhFileXls, Flame as PhFlame, Flask as PhFlask, FloppyDisk as PhFloppyDisk, Footprints as PhFootprints, GearSix as PhGearSix, Globe as PhGlobe, GridNine as PhGridNine, Heart as PhHeart, Heartbeat as PhHeartbeat, House as PhHouse, Image as PhImage, ImageSquare as PhImageSquare, Info as PhInfo, InstagramLogo as PhInstagramLogo, Key as PhKey, Layout as PhLayout, Lightning as PhLightning, Link as PhLink, LinkBreak as PhLinkBreak, LinkSimple as PhLinkSimple, LinkedinLogo as PhLinkedinLogo, List as PhList, Lock as PhLock, MagnifyingGlass as PhMagnifyingGlass, MapPin as PhMapPin, Microphone as PhMicrophone, Minus as PhMinus, Money as PhMoney, Monitor as PhMonitor, Moon as PhMoon, MusicNotes as PhMusicNotes, Package as PhPackage, PaperPlaneRight as PhPaperPlaneRight, Paperclip as PhPaperclip, Pause as PhPause, PauseCircle as PhPauseCircle, PencilSimple as PhPencilSimple, Phone as PhPhone, Play as PhPlay, PlayCircle as PhPlayCircle, Plus as PhPlus, Pulse as PhPulse, Question as PhQuestion, Receipt as PhReceipt, Rocket as PhRocket, Ruler as PhRuler, Scales as PhScales, ShareNetwork as PhShareNetwork, Shield as PhShield, ShieldCheck as PhShieldCheck, ShoppingBag as PhShoppingBag, SidebarSimple as PhSidebarSimple, SignOut as PhSignOut, SlidersHorizontal as PhSlidersHorizontal, Smiley as PhSmiley, SmileyMeh as PhSmileyMeh, SmileySad as PhSmileySad, Sparkle as PhSparkle, SquaresFour as PhSquaresFour, Stack as PhStack, Star as PhStar, TShirt as PhTShirt, Target as PhTarget, Timer as PhTimer, Trash as PhTrash, TrendDown as PhTrendDown, TrendUp as PhTrendUp, Trophy as PhTrophy, UploadSimple as PhUploadSimple, User as PhUser, UserCheck as PhUserCheck, UserCircle as PhUserCircle, UserMinus as PhUserMinus, UserPlus as PhUserPlus, Users as PhUsers, UsersThree as PhUsersThree, VideoCamera as PhVideoCamera, Warning as PhWarning, WarningCircle as PhWarningCircle, Waves as PhWaves, X as PhX, XCircle as PhXCircle,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon as PhIcon, IconWeight } from "@phosphor-icons/react";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & {
  size?: number | string;
  color?: string;
  strokeWidth?: number | string;
  absoluteStrokeWidth?: boolean;
  style?: CSSProperties;
  className?: string;
};
export type LucideIcon = ((props: IconProps) => ReactElement) & { displayName?: string };
export type LucideProps = IconProps;

function weightFor(strokeWidth: IconProps["strokeWidth"], fill: IconProps["fill"]): IconWeight {
  if (fill && fill !== "none" && fill !== "transparent") return "fill";
  const w = Number(strokeWidth);
  if (w >= 2.5) return "bold";
  if (w > 0 && w <= 1.25) return "light";
  return "regular";
}

function wrap(P: PhIcon, name: string): LucideIcon {
  const C = ({ size = 24, color = "currentColor", strokeWidth, fill, absoluteStrokeWidth: _a, ...rest }: IconProps) => (
    <P size={size} color={fill && fill !== "none" && fill !== "transparent" && color === "currentColor" ? String(fill) : color} weight={weightFor(strokeWidth, fill)} {...(rest as object)} />
  );
  C.displayName = name;
  return C;
}

export const Activity = wrap(PhPulse, "Activity");
export const AlertCircle = wrap(PhWarningCircle, "AlertCircle");
export const AlertTriangle = wrap(PhWarning, "AlertTriangle");
export const Apple = wrap(PhBowlFood, "Apple");
export const Archive = wrap(PhArchive, "Archive");
export const ArrowDown = wrap(PhArrowDown, "ArrowDown");
export const ArrowDownLeft = wrap(PhArrowDownLeft, "ArrowDownLeft");
export const ArrowLeft = wrap(PhArrowLeft, "ArrowLeft");
export const ArrowLeftRight = wrap(PhArrowsLeftRight, "ArrowLeftRight");
export const ArrowRight = wrap(PhArrowRight, "ArrowRight");
export const ArrowUp = wrap(PhArrowUp, "ArrowUp");
export const Banknote = wrap(PhMoney, "Banknote");
export const BarChart2 = wrap(PhChartBar, "BarChart2");
export const BarChart3 = wrap(PhChartBar, "BarChart3");
export const Battery = wrap(PhBatteryEmpty, "Battery");
export const BatteryFull = wrap(PhBatteryFull, "BatteryFull");
export const BatteryLow = wrap(PhBatteryLow, "BatteryLow");
export const BatteryMedium = wrap(PhBatteryMedium, "BatteryMedium");
export const Bed = wrap(PhBed, "Bed");
export const Bell = wrap(PhBell, "Bell");
export const BellRing = wrap(PhBellRinging, "BellRing");
export const Bike = wrap(PhBicycle, "Bike");
export const BookOpen = wrap(PhBookOpen, "BookOpen");
export const Briefcase = wrap(PhBriefcase, "Briefcase");
export const Building2 = wrap(PhBuildings, "Building2");
export const Calculator = wrap(PhCalculator, "Calculator");
export const Calendar = wrap(PhCalendarBlank, "Calendar");
export const CalendarCheck = wrap(PhCalendarCheck, "CalendarCheck");
export const CalendarClock = wrap(PhCalendarDots, "CalendarClock");
export const CalendarDays = wrap(PhCalendarDots, "CalendarDays");
export const CalendarPlus = wrap(PhCalendarPlus, "CalendarPlus");
export const CalendarRange = wrap(PhCalendarBlank, "CalendarRange");
export const Camera = wrap(PhCamera, "Camera");
export const Check = wrap(PhCheck, "Check");
export const CheckCheck = wrap(PhChecks, "CheckCheck");
export const CheckCircle = wrap(PhCheckCircle, "CheckCircle");
export const CheckCircle2 = wrap(PhCheckCircle, "CheckCircle2");
export const CheckSquare = wrap(PhCheckSquare, "CheckSquare");
export const ChevronDown = wrap(PhCaretDown, "ChevronDown");
export const ChevronDownIcon = wrap(PhCaretDown, "ChevronDownIcon");
export const ChevronLeft = wrap(PhCaretLeft, "ChevronLeft");
export const ChevronLeftIcon = wrap(PhCaretLeft, "ChevronLeftIcon");
export const ChevronRight = wrap(PhCaretRight, "ChevronRight");
export const ChevronRightIcon = wrap(PhCaretRight, "ChevronRightIcon");
export const ChevronUp = wrap(PhCaretUp, "ChevronUp");
export const Circle = wrap(PhCircle, "Circle");
export const Clock = wrap(PhClock, "Clock");
export const CloudRain = wrap(PhCloudRain, "CloudRain");
export const Coffee = wrap(PhCoffee, "Coffee");
export const Compass = wrap(PhCompass, "Compass");
export const Copy = wrap(PhCopy, "Copy");
export const CopyPlus = wrap(PhCopySimple, "CopyPlus");
export const CreditCard = wrap(PhCreditCard, "CreditCard");
export const DollarSign = wrap(PhCurrencyDollar, "DollarSign");
export const Download = wrap(PhDownloadSimple, "Download");
export const Droplets = wrap(PhDrop, "Droplets");
export const Edit2 = wrap(PhPencilSimple, "Edit2");
export const ExternalLink = wrap(PhArrowSquareOut, "ExternalLink");
export const Eye = wrap(PhEye, "Eye");
export const EyeOff = wrap(PhEyeSlash, "EyeOff");
export const FileSpreadsheet = wrap(PhFileXls, "FileSpreadsheet");
export const FileText = wrap(PhFileText, "FileText");
export const Flame = wrap(PhFlame, "Flame");
export const FlaskConical = wrap(PhFlask, "FlaskConical");
export const Footprints = wrap(PhFootprints, "Footprints");
export const Frown = wrap(PhSmileySad, "Frown");
export const Globe = wrap(PhGlobe, "Globe");
export const Grid3x3 = wrap(PhGridNine, "Grid3x3");
export const GripVertical = wrap(PhDotsSixVertical, "GripVertical");
export const Heart = wrap(PhHeart, "Heart");
export const HeartPulse = wrap(PhHeartbeat, "HeartPulse");
export const HelpCircle = wrap(PhQuestion, "HelpCircle");
export const Home = wrap(PhHouse, "Home");
export const Image = wrap(PhImage, "Image");
export const ImageIcon = wrap(PhImage, "ImageIcon");
export const ImagePlus = wrap(PhImageSquare, "ImagePlus");
export const Info = wrap(PhInfo, "Info");
export const Instagram = wrap(PhInstagramLogo, "Instagram");
export const KeyRound = wrap(PhKey, "KeyRound");
export const Layers = wrap(PhStack, "Layers");
export const LayoutDashboard = wrap(PhSquaresFour, "LayoutDashboard");
export const LayoutTemplate = wrap(PhLayout, "LayoutTemplate");
export const Link = wrap(PhLink, "Link");
export const Link2 = wrap(PhLinkSimple, "Link2");
export const Linkedin = wrap(PhLinkedinLogo, "Linkedin");
export const List = wrap(PhList, "List");
export const Lock = wrap(PhLock, "Lock");
export const LogOut = wrap(PhSignOut, "LogOut");
export const Mail = wrap(PhEnvelope, "Mail");
export const MapPin = wrap(PhMapPin, "MapPin");
export const Meh = wrap(PhSmileyMeh, "Meh");
export const MessageCircle = wrap(PhChatCircle, "MessageCircle");
export const MessageSquare = wrap(PhChat, "MessageSquare");
export const Mic = wrap(PhMicrophone, "Mic");
export const Minus = wrap(PhMinus, "Minus");
export const Monitor = wrap(PhMonitor, "Monitor");
export const Moon = wrap(PhMoon, "Moon");
export const MoreHorizontal = wrap(PhDotsThree, "MoreHorizontal");
export const MoreVertical = wrap(PhDotsThreeVertical, "MoreVertical");
export const Music2 = wrap(PhMusicNotes, "Music2");
export const Package = wrap(PhPackage, "Package");
export const PanelLeft = wrap(PhSidebarSimple, "PanelLeft");
export const Paperclip = wrap(PhPaperclip, "Paperclip");
export const PartyPopper = wrap(PhConfetti, "PartyPopper");
export const Pause = wrap(PhPause, "Pause");
export const PauseCircle = wrap(PhPauseCircle, "PauseCircle");
export const Pencil = wrap(PhPencilSimple, "Pencil");
export const Phone = wrap(PhPhone, "Phone");
export const Play = wrap(PhPlay, "Play");
export const PlayCircle = wrap(PhPlayCircle, "PlayCircle");
export const Plus = wrap(PhPlus, "Plus");
export const Receipt = wrap(PhReceipt, "Receipt");
export const RefreshCw = wrap(PhArrowsClockwise, "RefreshCw");
export const Rocket = wrap(PhRocket, "Rocket");
export const RotateCcw = wrap(PhArrowCounterClockwise, "RotateCcw");
export const Ruler = wrap(PhRuler, "Ruler");
export const Save = wrap(PhFloppyDisk, "Save");
export const Scale = wrap(PhScales, "Scale");
export const Search = wrap(PhMagnifyingGlass, "Search");
export const Send = wrap(PhPaperPlaneRight, "Send");
export const Settings = wrap(PhGearSix, "Settings");
export const Settings2 = wrap(PhSlidersHorizontal, "Settings2");
export const Share2 = wrap(PhShareNetwork, "Share2");
export const Shield = wrap(PhShield, "Shield");
export const ShieldCheck = wrap(PhShieldCheck, "ShieldCheck");
export const Shirt = wrap(PhTShirt, "Shirt");
export const ShoppingBag = wrap(PhShoppingBag, "ShoppingBag");
export const SlidersHorizontal = wrap(PhSlidersHorizontal, "SlidersHorizontal");
export const Smile = wrap(PhSmiley, "Smile");
export const Sparkles = wrap(PhSparkle, "Sparkles");
export const Star = wrap(PhStar, "Star");
export const Target = wrap(PhTarget, "Target");
export const Timer = wrap(PhTimer, "Timer");
export const Trash2 = wrap(PhTrash, "Trash2");
export const TrendingDown = wrap(PhTrendDown, "TrendingDown");
export const TrendingUp = wrap(PhTrendUp, "TrendingUp");
export const Trophy = wrap(PhTrophy, "Trophy");
export const Unlink = wrap(PhLinkBreak, "Unlink");
export const Upload = wrap(PhUploadSimple, "Upload");
export const User = wrap(PhUser, "User");
export const UserCheck = wrap(PhUserCheck, "UserCheck");
export const UserCircle2 = wrap(PhUserCircle, "UserCircle2");
export const UserMinus = wrap(PhUserMinus, "UserMinus");
export const UserPlus = wrap(PhUserPlus, "UserPlus");
export const Users = wrap(PhUsers, "Users");
export const Users2 = wrap(PhUsersThree, "Users2");
export const Video = wrap(PhVideoCamera, "Video");
export const Waves = wrap(PhWaves, "Waves");
export const X = wrap(PhX, "X");
export const XCircle = wrap(PhXCircle, "XCircle");
export const Zap = wrap(PhLightning, "Zap");

/** TOGO's training icon (the bottom-bar "Training" tab, session cards). */
export const Dumbbell = wrap(PhBarbell, "Dumbbell");
