PDS_VERSION_ID               = PDS3
RECORD_TYPE                  = STREAM

OBJECT                       = TEXT
  INTERCHANGE_FORMAT         = ASCII
  PUBLICATION_DATE           = 2013-02-06
  NOTE                       = "Introduction to REMS EDR Data"
END_OBJECT                   = TEXT
END

                        Mars Science Laboratory
         Rover Environmental Monitoring Station Raw Data Archive


=======================================================================
INTRODUCTION
=======================================================================

This volume contains raw uncalibrated data as taken from the REMS
instrument aboard the MSL mission. Included are data from all the
sensors that compose the instrument (wind, air temperature, ground
temperature, ultraviolet, humidity and pressure), along with
engineering information and configuration parameters. 

Also in this volume there is documentation of the data format used
along with the calibration plan, where much information about the
instrument can be found.

=======================================================================
VOLUME INFORMATION
=======================================================================

top-level directory
|
|- AAREADME.TXT            This file.
|
|- ERRATA.TXT               Listing of known errors on this volume.
|
|- VOLDESC.CAT              A description of the contents of this volume.
|
|- [CATALOG]                Directory with information about the data set.
|     |
|     |- CATINFO.TXT        Description of files in this directory.
|     |
|     |- REMS_EDRDS.CAT     Description of this data set.
|     |
|     |- REMS_INST.CAT      Description of the REMS instrument.
|     |
|     |- MSL_INSTHOST.CAT   Description of the MSL Curiosity rover.
|     |
|     |- MSL_MISSION.CAT    Description of the MSL mission
|     |
|     |- REMS_PERSON.CAT    Listing of people involved in the production 
|     |                     of this data set.
|     |
|     |- MSL_REF.CAT        List of references.
|     |- REMS_REF.CAT 
|     |
|     |
|- [DATA]                REMS EDR data products, divided by sol.
|     |
|     |- [SOLXXXX]
|
|
|- [DOCUMENT]                  Directory containing the documentation.
|     |
|     |- DOCINFO.TXT           Description of files in this directory.
|     |
|     |- MSL_REMS_EDR_SIS.PDF  Description of the data product content and
|     |                        formats as a PDF file.
|     |
|     |- MSL_REMS_EDR_SIS.HTM  Description of the data product content and
|     |                        formats as a HTML file.
|     |
|     |- MSL_REMS_EDR_SIS.LBL  Label describing both the REMS_EDR_SIS.PDF and
|     |                        REMS_EDR_SIS.HTML files.
|     |
|     |- MSL_EDR_VOLSIS.PDF    Description of the archive content and formats
|     |                        as a PDF file.
|     |
|     |- MSL_EDR_VOLSIS.LBL    Label describing the MSL_EDR_VOLSIS.PDF files.
|     |
|     |- REMS_CALIB_PLAN.PDF   REMS instrument calibration plan document.
|     |
|     |- REMS_CALIB_PLAN.HTM   REMS instrument calibration plan document as a
|     |                        HTML file.
|     |
|     |- REMS_CALIB_PLAN.LBL   Label describing both the REMS_CALIB_PLAN.PDF
|     |                        and the REMS_CALIB_PLAN.HTML files.
|     |
|     |- PPPCS_VOL9_MAY_13_2016.PDF, LBL - The MSL Pointing, Positioning,
|     |                        Phasing and Coordinate Systems (PPPCS) 
|     |                        Document, Volume 9: Surface Remote Sensing 
|     |                        and Navigation, in pdf format and its 
|     |                        PDS label. 
|     |
|
|- [INDEX]     PDS index files
|     |
|     |- INDINFO.TXT     Description of files in this directory.
|     |
|     |- INDEX.LBL       A label describing the file INDEX.TAB.
|     |
|     |- INDEX.TAB       Index to the data in this volume.
|     |
| - [LABEL]    A directory containing files with repeated label information.
|     |
|     | - LABINFO.TXT    Description of files in this directory.
|     |
|     | - *.FMT          Format files describing tables structures.
|

=======================================================================
QUICK START - BEGINNING TO USE THE VOLUME
=======================================================================

For a quick start, it would be helpful to first familiarize oneself
with the contents of the two SISes (Software Interface Specification)
documents, in the DOCUMENT directory. The data SIS (REMS_EDR_SIS.PDF)
describes the data in the archive. The volume SIS (MSL_EDR_VOLSIS.PDF)
describes the layout of all volumes of the MSL mission, including this
one. 

All the science data on this volume is stored in ASCII files, with
values separated by commas so they can be easily loaded into any
software that can read CSV files.

=======================================================================
DISK FORMAT
=======================================================================

This disk is formatted according to the ISO-9660_LEVEL2 standard, with
the exception that file names may be up to 40 characters long
(including the period and the three character extension), instead of
the 31 character limit established by the standard.

=======================================================================
FILE FORMATS
=======================================================================

The following file formats can be found in this volume:

CATALOG FILE FORMAT

.CAT files. Found in the ROOT and CATALOG directories. Object oriented
structure: `keyword = value'.  All lines terminated with carriage
return and line feed characters.

DOCUMENT FILE FORMAT

 .TXT and .PDF suffixes. Found in all top-level
directories. TXT-suffix files are ASCII files with embedded PDS
labels. Lines are terminated with carriage return and line feed
characters. PDF files are binary files written in the Portable
Document Format, a proprietary format of Adobe Software Inc.

PDS LABEL FORMAT

PDS labels are object-oriented structures consisting of `keyword =
value' statements. PDS labels are detached from the associated file (
.LBL extension). Lines are terminated with the carriage return and
linefeed characters.

TABULAR FILE FORMAT

File suffixes are  .TAB, and all files are provided in ASCII.

ASCII files ( .TAB) are found in the INDEX and DATA directories.
These files are formatted for direct reading into many database
management systems on various operating systems. Fields are enclosed
by double quotes, and separated by commas. Character fields are left
justified and padded to a constant length with spaces if
required. Numeric fields are right justified. The `start bytes' and
`bytes' values listed in the labels count data only, not quotes,
commas or external spaces. The records are fixed length and terminated
by the carriage return and line-feed characters.

=======================================================================
INTERFERENCES AND KNOWN ISSUES
=======================================================================

For the first 72 sols of operations, for each 5 minutes block, the
wind sensor was set off during the first minute and during the last 5
seconds, because it was believed it was causing noise to the rest of
the sensors. As this was not fully proved, after sol 73 the wind
sensor is always on each time REMS is taking measurements.

=======================================================================
ERRATA AND DISCLAIMER
=======================================================================

A cumulative list of anomalies and errors is maintained in the file 
ERRATA.TXT at the root directory of this volume.

Although considerable care has gone into making this volume, errors are 
both possible and likely. Users of the data are advised to exercise
the same caution as they would when dealing with any other unknown
data set.

Reports of errors or difficulties would be appreciated. Please contact
one of the persons listed herein.

=======================================================================
WHOM TO CONTACT FOR INFORMATION
=======================================================================

For questions concerning this volume set and its data products:

Address:     Javier Gomez-Elvira
             Centro de Astrobiologia. INTA
             CTRA Ajalvir, Km 4
             28850 Torrejon de Ardoz
             Spain
Phone:       +34 91 520 6436
Email:       gomezej@cab.inta-csic.es

For questions concerning the PDS:

Address:     Lyle Huber
             New Mexico State University
             Las Cruces
             NM 88003

Phone:       (575) 646-1862
Email:       lhuber@nmsu.edu

